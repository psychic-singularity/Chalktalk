import asyncio
import json
from uuid import uuid4

import httpx2 as httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.api.voice import MAX_AUDIO_BYTES
from app.config import REPO_ROOT, Settings
from app.main import create_app
from app.schemas.voice import Transcription

# Authored container-prefix fixture; the mocked provider handles codec validation.
AUDIO = b"\x1aE\xdf\xa3" + b"authored-mock-audio"


@pytest.fixture
def client():
    app = create_app(Settings(_env_file=None, app_mode="fixture", sarvam_api_key="test-only-key"))
    with TestClient(app) as client:
        yield client


def mock_provider(client, handler):
    provider = client.app.state.transcriber
    client.portal.call(provider.client.aclose)
    provider.client = httpx.AsyncClient(transport=httpx.MockTransport(handler))


def upload(client, audio=AUDIO, mime="audio/webm;codecs=opus", language="hinglish", **kwargs):
    return client.post(
        f"/api/voice/transcribe?language={language}",
        content=audio,
        headers={"Content-Type": mime},
        **kwargs,
    )


@pytest.mark.parametrize(
    "language,code,mode,text",
    [
        ("en", "en-IN", "transcribe", "Explain binary tree"),
        ("hi", "hi-IN", "transcribe", "पेड़ समझाइए"),
        ("hinglish", "unknown", "codemix", "binary tree समझाओ"),
    ],
)
def test_provider_multipart_and_language(client, language, code, mode, text):
    def handler(request):
        assert str(request.url) == "https://api.sarvam.ai/speech-to-text"
        assert request.headers["api-subscription-key"] == "test-only-key"
        assert request.headers["content-type"].startswith("multipart/form-data")
        body = request.content
        for field, value in [("model", "saaras:v4"), ("mode", mode), ("language_code", code)]:
            assert f'name="{field}"\r\n\r\n{value}\r\n'.encode() in body
        assert AUDIO in body
        assert b'filename="recording.webm"' in body
        return httpx.Response(200, json={"transcript": text, "language_code": code})

    mock_provider(client, handler)
    response = upload(client, language=language)
    assert response.status_code == 200
    assert response.json()["transcript"] == text
    assert response.headers["cache-control"] == "no-store"
    assert "test-only-key" not in response.text


@pytest.mark.parametrize(
    "status,expected", [(401, 502), (403, 502), (429, 429), (500, 502), (400, 422)]
)
def test_sanitized_provider_failures(client, status, expected):
    mock_provider(client, lambda _: httpx.Response(status, text="secret-provider-detail"))
    response = upload(client)
    assert response.status_code == expected
    assert "secret-provider-detail" not in response.text
    if expected == 429:
        assert response.headers["retry-after"] == "2"


@pytest.mark.parametrize(
    "payload,status,code",
    [
        ({"transcript": "  "}, 422, "voice_silence"),
        ({"transcript": 45}, 502, "voice_provider_failed"),
        ({"transcript": "x" * 2001}, 502, "voice_provider_failed"),
        ({}, 502, "voice_provider_failed"),
    ],
)
def test_silence_and_invalid_response(client, payload, status, code):
    mock_provider(client, lambda _: httpx.Response(200, json=payload))
    response = upload(client)
    assert response.status_code == status
    assert response.json()["error"]["code"] == code


@pytest.mark.parametrize(
    "error,status", [(httpx.ReadTimeout("secret"), 504), (httpx.ConnectError("secret"), 502)]
)
def test_transport_failures(client, error, status):
    def handler(_):
        raise error

    mock_provider(client, handler)
    response = upload(client)
    assert response.status_code == status
    assert "secret" not in response.text
    assert client.app.state.transcriber.active == 0


@pytest.mark.parametrize(
    "audio,mime,status",
    [
        (b"", "audio/webm", 422),
        (b"fake", "audio/webm", 415),
        (AUDIO, "text/html", 415),
        (b"x" * (MAX_AUDIO_BYTES + 1), "audio/webm", 413),
    ],
)
def test_audio_validation_before_provider(client, audio, mime, status):
    mock_provider(client, lambda _: pytest.fail("Invalid audio must not reach provider"))
    assert upload(client, audio, mime).status_code == status


def test_chunked_size_limit(client):
    def chunks():
        yield AUDIO
        yield b"x" * MAX_AUDIO_BYTES

    assert upload(client, chunks()).status_code == 413


def test_language_origin_and_missing_key(client):
    assert upload(client, language="invented").status_code == 422
    response = client.post(
        "/api/voice/transcribe",
        content=AUDIO,
        headers={"content-type": "audio/webm", "origin": "https://untrusted.example"},
    )
    assert response.status_code == 403
    client.app.state.settings.sarvam_api_key = None
    assert upload(client).status_code == 503


def test_capacity_and_cancellation_release(client):
    provider = client.app.state.transcriber
    provider.active = 2
    assert upload(client).status_code == 429
    provider.active = 0

    async def handler(_):
        raise asyncio.CancelledError()

    mock_provider(client, handler)

    async def cancelled():
        with pytest.raises(asyncio.CancelledError):
            await provider.transcribe(AUDIO, "audio/webm", "webm", "en")
        assert provider.active == 0

    client.portal.call(cancelled)


def test_transcript_uses_existing_teaching_agent(client):
    mock_provider(client, lambda _: httpx.Response(200, json={"transcript": "Explain binary tree"}))
    text = upload(client).json()["transcript"]
    session = client.post("/api/v1/sessions", json={"requestId": str(uuid4())}).json()
    response = client.post(
        f"/api/v1/sessions/{session['id']}/turns",
        json={
            "requestId": str(uuid4()),
            "baseRevision": session["boardRevision"],
            "question": text,
        },
    )
    assert response.status_code == 202


def test_shared_voice_contract():
    data = json.loads((REPO_ROOT / "fixtures/voice.json").read_text(encoding="utf-8"))
    for payload in data["valid"]:
        Transcription.model_validate(payload)
    for payload in data["invalid"]:
        with pytest.raises(ValidationError):
            Transcription.model_validate(payload)
    schema = json.loads((REPO_ROOT / "contracts/voice.v1.schema.json").read_text())
    assert schema == Transcription.model_json_schema()
