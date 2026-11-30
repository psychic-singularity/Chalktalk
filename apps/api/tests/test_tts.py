import asyncio
import json
from copy import deepcopy

import httpx2 as httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import REPO_ROOT, Settings
from app.main import create_app
from app.schemas.speech import SynthesisRequest, SynthesizedSpeech
from app.schemas.teaching import SegmentPlan
from app.services.tts import TTSService

# Authored mock bytes only, not a recording or generated speech.
FIXTURE = json.loads((REPO_ROOT / "fixtures/synthesis.json").read_text(encoding="utf-8"))
SPEECH = FIXTURE["valid"][0]


@pytest.fixture
def client():
    settings = Settings(
        _env_file=None, elevenlabs_api_key="private-key", elevenlabs_voice_id="test-voice"
    )
    with TestClient(create_app(settings)) as client:
        yield client


def mock(client, handler):
    service = client.app.state.tts
    client.portal.call(service.client.aclose)
    service.client = httpx.AsyncClient(transport=httpx.MockTransport(handler))


@pytest.mark.parametrize("language,expected", [("en", "en"), ("hi", "hi"), ("hinglish", None)])
def test_documented_endpoint_fields_and_both_alignments(client, language, expected, caplog):
    def handler(request):
        assert request.url.path == "/v1/text-to-speech/test-voice/with-timestamps"
        assert request.url.params["output_format"] == "mp3_44100_128"
        assert request.headers["xi-api-key"] == "private-key"
        body = json.loads(request.content)
        assert body["text"] == "नमस्ते friend"
        assert body["model_id"] == "eleven_flash_v2_5"
        assert body.get("language_code") == expected
        return httpx.Response(
            200,
            json={
                k: v
                for k, v in SPEECH.items()
                if k in {"audio_base64", "alignment", "normalized_alignment"}
            },
        )

    mock(client, handler)
    response = client.post(
        "/api/voice/synthesize", json={"narration": "नमस्ते friend", "language": language}
    )
    assert response.status_code == 200
    assert response.json() == SPEECH
    assert response.headers["cache-control"] == "no-store"
    assert "private-key" not in response.text + caplog.text
    assert "नमस्ते friend" not in caplog.text


@pytest.mark.parametrize(
    "status,expected", [(401, 502), (402, 402), (404, 502), (429, 429), (500, 502)]
)
def test_provider_errors_never_echo_details(client, status, expected):
    mock(client, lambda _: httpx.Response(status, text="private-key student text"))
    response = client.post("/api/voice/synthesize", json={"narration": "Hello"})
    assert response.status_code == expected
    assert "private-key" not in response.text and "student text" not in response.text
    if expected == 429:
        assert response.headers["retry-after"] == "2"
    if expected == 402:
        assert response.json()["error"]["code"] == "tts_payment_required"
        assert "Check your plan, credits and voice access" in response.json()["error"]["message"]
    if status == 404:
        assert response.json()["error"]["code"] == "tts_configuration_not_found"
        assert "ELEVENLABS_VOICE_ID" in response.json()["error"]["message"]
    assert client.app.state.tts.active == 0


@pytest.mark.parametrize("payload", FIXTURE["invalid"])
def test_malformed_alignment_is_rejected(client, payload):
    mock(client, lambda _: httpx.Response(200, json=payload))
    assert client.post("/api/voice/synthesize", json={"narration": "Hello"}).status_code == 502


@pytest.mark.parametrize(
    "error,status", [(httpx.ReadTimeout("secret"), 504), (httpx.ConnectError("secret"), 502)]
)
def test_transport_failure(client, error, status):
    def handler(_):
        raise error

    mock(client, handler)
    assert client.post("/api/voice/synthesize", json={"narration": "Hi"}).status_code == status
    assert client.app.state.tts.active == 0


def test_size_missing_configuration_and_capacity(client):
    assert Settings(_env_file=None, elevenlabs_voice_id="").elevenlabs_voice_id is None
    mock(client, lambda _: pytest.fail("Invalid request must not reach provider"))
    assert client.post("/api/voice/synthesize", json={"narration": "x" * 601}).status_code == 422
    assert client.post("/api/voice/synthesize", json={"narration": " "}).status_code == 422
    assert (
        client.post(
            "/api/voice/synthesize",
            content=b"x" * 1_200_001,
            headers={"content-type": "application/json"},
        ).status_code
        == 413
    )
    assert (
        client.post(
            "/api/voice/synthesize",
            json={"narration": "Hi"},
            headers={"origin": "https://untrusted.example"},
        ).status_code
        == 403
    )
    client.app.state.tts.active = 2
    assert client.post("/api/voice/synthesize", json={"narration": "Hi"}).status_code == 429
    client.app.state.settings.elevenlabs_voice_id = None
    assert client.post("/api/voice/synthesize", json={"narration": "Hi"}).status_code == 503


def test_large_response_is_bounded(client):
    mock(client, lambda _: httpx.Response(200, content=b"x" * 2_500_001))
    assert client.post("/api/voice/synthesize", json={"narration": "Hi"}).status_code == 502


def test_cache_opt_in_ttl_lru_settings_and_copy_isolation():
    async def run():
        now = [0]
        settings = Settings(
            _env_file=None,
            elevenlabs_api_key="key",
            elevenlabs_voice_id="voice",
            tts_cache_entries=1,
        )
        service = TTSService(settings, clock=lambda: now[0])
        await service.client.aclose()
        calls = []

        def handler(request):
            calls.append(json.loads(request.content))
            return httpx.Response(200, json=SPEECH)

        service.client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        try:
            body = SynthesisRequest(narration="Reusable hello", cacheable=True, language="en")
            result = await service.synthesize(body)
            result.alignment.characters[0] = "X"
            assert (await service.synthesize(body)).alignment.characters[0] == "H"
            assert len(calls) == 1
            await service.synthesize(body.model_copy(update={"language": "hi"}))
            assert len(calls) == 2 and len(service.cache) == 1
            await service.synthesize(body)
            assert len(calls) == 3
            now[0] = 301
            service.cleanup()
            assert not service.cache and service.cache_bytes == 0
            await service.synthesize(body)
            settings.elevenlabs_voice_id = "other-voice"
            await service.synthesize(body)
            assert len(calls) == 5
            await service.synthesize(body.model_copy(update={"cacheable": False}))
            assert len(calls) == 6
            settings.tts_cache_entries = 0
            await service.synthesize(body)
            assert len(calls) == 7
        finally:
            await service.close()
        assert not service.cache

    asyncio.run(run())


def test_multilingual_v2_does_not_send_unsupported_language_code(client):
    client.app.state.settings.elevenlabs_model = "eleven_multilingual_v2"

    def handler(request):
        assert "language_code" not in json.loads(request.content)
        return httpx.Response(200, json={**SPEECH, "normalized_alignment": None})

    mock(client, handler)
    response = client.post("/api/voice/synthesize", json={"narration": "Hi", "language": "hi"})
    assert response.status_code == 200 and response.json()["normalized_alignment"] is None


def test_cancelled_request_releases_capacity(client):
    async def handler(_):
        raise asyncio.CancelledError()

    mock(client, handler)

    async def run():
        with pytest.raises(asyncio.CancelledError):
            await client.app.state.tts.synthesize(SynthesisRequest(narration="Hi"))
        assert client.app.state.tts.active == 0

    client.portal.call(run)


def test_shared_contracts_and_timing_bounds():
    assert (
        SynthesisRequest.model_json_schema()["properties"]["narration"]["maxLength"]
        == (SegmentPlan.model_json_schema()["properties"]["narration"]["maxLength"])
    )
    for payload in FIXTURE["valid"]:
        SynthesizedSpeech.model_validate(payload)
    for payload in FIXTURE["invalid"]:
        with pytest.raises(ValidationError):
            SynthesizedSpeech.model_validate(payload)
    for payload in FIXTURE["request"]["valid"]:
        SynthesisRequest.model_validate(payload)
    for payload in FIXTURE["request"]["invalid"]:
        with pytest.raises(ValidationError):
            SynthesisRequest.model_validate(payload)
    for time in [float("nan"), float("inf"), -1, 61]:
        payload = deepcopy(SPEECH)
        payload["alignment"]["character_end_times_seconds"][1] = time
        with pytest.raises(ValidationError):
            SynthesizedSpeech.model_validate(payload)
    for name, model in [
        ("synthesis.v1", SynthesizedSpeech),
        ("synthesis-request.v1", SynthesisRequest),
    ]:
        assert (
            json.loads((REPO_ROOT / "contracts" / f"{name}.schema.json").read_text())
            == model.model_json_schema()
        )
