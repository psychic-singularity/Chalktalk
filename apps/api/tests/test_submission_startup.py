"""Submission startup checks never load local credentials or call live providers."""

import asyncio
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.config import REPO_ROOT, Settings
from app.main import create_app


@pytest.fixture(autouse=True)
def clear_provider_environment(monkeypatch):
    for field in Settings.model_fields:
        monkeypatch.delenv(field.upper(), raising=False)


@pytest.mark.parametrize("source", ["absent", "example"])
def test_keyless_startup_and_explicit_missing_key_messages(tmp_path, source):
    path = tmp_path / ".env"
    if source == "example":
        path.write_text((REPO_ROOT / ".env.example").read_text(encoding="utf-8"))
    with TestClient(create_app(Settings(_env_file=path))) as client:
        assert client.get("/api/v1/health").json() == {"status": "ok", "mode": "fixture"}
        session = client.post("/api/v1/sessions", json={"requestId": str(uuid4())})
        assert session.status_code == 201
        speech = client.post("/api/voice/synthesize", json={"narration": "Hello."})
        assert speech.status_code == 503
        assert "key not set (ELEVENLABS_API_KEY)" in speech.json()["error"]["message"]
        voice = client.post(
            "/api/voice/transcribe",
            content=b"\x1aE\xdf\xa3authored",
            headers={"content-type": "audio/webm"},
        )
        assert voice.status_code == 503
        assert "key not set (SARVAM_API_KEY)" in voice.json()["error"]["message"]
        assert client.get("/api/v1/health").status_code == 200


@pytest.mark.parametrize("provider", ["openrouter", "gemini"])
def test_live_teaching_without_a_key_reports_configuration_not_a_crash(provider):
    with TestClient(
        create_app(Settings(_env_file=None, app_mode="live", teaching_provider=provider))
    ) as client:
        session = client.post("/api/v1/sessions", json={"requestId": str(uuid4())}).json()
        result = client.post(
            f"/api/v1/sessions/{session['id']}/lesson-turns",
            json={
                "requestId": str(uuid4()),
                "baseRevision": 0,
                "question": "Explain binary search",
            },
        )
        assert result.status_code == 202

        async def settle():
            await asyncio.gather(*list(client.app.state.teaching.tasks))

        client.portal.call(settle)
        turn_id = result.json()["turn"]["turnId"]
        turn = client.get(f"/api/v1/sessions/{session['id']}/turns/{turn_id}").json()
        assert turn["status"] == "failed"
        assert "key not set" in turn["error"]["message"]
        assert client.get("/api/v1/health").status_code == 200


def test_example_covers_all_backend_settings():
    names = {
        line.split("=", 1)[0]
        for line in (REPO_ROOT / ".env.example").read_text().splitlines()
        if line and not line.startswith("#") and "=" in line
    }
    assert {field.upper() for field in Settings.model_fields} <= names


def test_startup_with_nonworking_placeholder_keys():
    settings = Settings(
        _env_file=None,
        app_mode="live",
        openrouter_api_key="not-a-real-key",
        sarvam_api_key="not-a-real-key",
        elevenlabs_api_key="not-a-real-key",
        elevenlabs_voice_id="placeholder_voice",
    )
    with TestClient(create_app(settings)) as client:
        assert client.get("/api/v1/health").status_code == 200
