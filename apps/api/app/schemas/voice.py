from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

VoiceLanguage = Literal["en", "hi", "hinglish"]


class Transcription(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    protocolVersion: Literal["voice.v1"]
    transcript: str = Field(min_length=1, max_length=2000, pattern=r"\S")
    languageCode: str | None = Field(max_length=32)
    provider: Literal["sarvam"]


class SarvamResponse(BaseModel):
    # Provider may add fields; only these fields cross our browser boundary.
    model_config = ConfigDict(strict=True)

    transcript: str = Field(max_length=2000)
    language_code: str | None = Field(default=None, max_length=32)
