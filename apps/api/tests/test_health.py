import json

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import REPO_ROOT, Settings
from app.main import create_app
from app.schemas.health import HealthResponse


def test_health_uses_settings_and_does_not_need_providers():
    client = TestClient(create_app(Settings(_env_file=None, app_mode="live")))
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "mode": "live"}


def test_environment_and_dotenv_loading(tmp_path, monkeypatch):
    env_file = tmp_path / ".env"
    env_file.write_text(
        'APP_MODE=live\nCORS_ALLOWED_ORIGINS=["https://classroom.example"]\n', encoding="utf-8"
    )
    monkeypatch.delenv("APP_MODE", raising=False)
    monkeypatch.delenv("CORS_ALLOWED_ORIGINS", raising=False)
    settings = Settings(_env_file=env_file)
    assert settings.app_mode == "live"
    assert settings.cors_allowed_origins == ["https://classroom.example"]
    monkeypatch.setenv("APP_MODE", "fixture")
    assert Settings(_env_file=env_file).app_mode == "fixture"


def test_cors_only_allows_configured_origin():
    client = TestClient(
        create_app(Settings(_env_file=None, cors_allowed_origins=["https://classroom.example"]))
    )
    allowed = client.options(
        "/api/v1/health",
        headers={"Origin": "https://classroom.example", "Access-Control-Request-Method": "GET"},
    )
    assert allowed.status_code == 200
    assert allowed.headers["access-control-allow-origin"] == "https://classroom.example"
    rejected = client.options(
        "/api/v1/health",
        headers={"Origin": "https://other.example", "Access-Control-Request-Method": "GET"},
    )
    assert rejected.status_code == 400
    assert "access-control-allow-origin" not in rejected.headers


@pytest.mark.parametrize("origin", ["*", "ftp://localhost", "http://localhost/path"])
def test_invalid_cors_configuration_fails_fast(origin):
    with pytest.raises(ValidationError):
        Settings(_env_file=None, cors_allowed_origins=[origin])


def test_invalid_mode_fails_fast():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, app_mode="pretend")


def test_shared_health_fixtures_and_schema():
    fixtures = json.loads((REPO_ROOT / "fixtures/health.json").read_text(encoding="utf-8"))
    for payload in fixtures["valid"]:
        HealthResponse.model_validate(payload)
    for payload in fixtures["invalid"]:
        with pytest.raises(ValidationError):
            HealthResponse.model_validate(payload)
    committed = json.loads(
        (REPO_ROOT / "contracts/health.v1.schema.json").read_text(encoding="utf-8")
    )
    assert committed == HealthResponse.model_json_schema()
