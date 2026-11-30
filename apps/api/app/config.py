from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=REPO_ROOT / ".env", env_file_encoding="utf-8", extra="ignore"
    )

    app_mode: Literal["fixture", "live"] = "fixture"
    teaching_provider: Literal["openrouter", "gemini"] = "openrouter"
    teaching_diagnostics: bool = False
    openrouter_api_key: SecretStr | None = None
    openrouter_model: str = Field(
        default="nvidia/nemotron-3.5-lightning",
        max_length=160,
        pattern=r"^[a-z0-9][a-z0-9._-]*/[a-z0-9][a-z0-9._:-]*$",
    )
    openrouter_upstream: str = Field(
        default="Fireworks",
        max_length=80,
        pattern=r"^[A-Za-z0-9][A-Za-z0-9 ./_-]*$",
    )
    openrouter_reasoning: Literal["disabled", "enabled", "default"] = "disabled"
    gemini_api_key: SecretStr | None = None
    gemini_model: str | None = None
    sarvam_api_key: SecretStr | None = None
    sarvam_model: Literal["saaras:v4", "saaras:v3"] = "saaras:v4"
    elevenlabs_api_key: SecretStr | None = None
    elevenlabs_voice_id: str | None = Field(default=None, pattern=r"^[A-Za-z0-9_-]{1,80}$")
    elevenlabs_model: Literal["eleven_flash_v2_5", "eleven_multilingual_v2"] = "eleven_flash_v2_5"
    elevenlabs_language_code: Literal["auto", "en", "hi"] = "auto"
    tts_cache_entries: int = Field(default=0, ge=0, le=64)
    tts_cache_ttl_seconds: int = Field(default=300, ge=1, le=3600)
    cors_allowed_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    @field_validator("elevenlabs_voice_id", mode="before")
    @classmethod
    def optional_voice(cls, value):
        # A copied, unconfigured .env.example must still support keyless text teaching.
        return value.strip() or None if isinstance(value, str) else value

    @field_validator("cors_allowed_origins")
    @classmethod
    def validate_origins(cls, origins: list[str]) -> list[str]:
        for origin in origins:
            parsed = urlsplit(origin)
            if (
                parsed.scheme not in {"http", "https"}
                or not parsed.netloc
                or parsed.path
                or parsed.query
                or parsed.fragment
                or parsed.username
                or parsed.password
            ):
                raise ValueError("CORS origins must be explicit HTTP(S) origins without paths")
        return origins
