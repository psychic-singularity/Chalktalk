import base64
import binascii
import math
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.schemas.board import BoardDocument, Identifier
from app.schemas.teaching import SegmentPlan
from app.schemas.timeline import DrawingTimeline
from app.schemas.voice import VoiceLanguage


class PlaybackScope(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    sessionId: Identifier
    turnId: Identifier
    epoch: int = Field(ge=0)
    segmentIndex: int = Field(ge=0, le=7)


class SynthesisRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    # Same bound as SegmentPlan.narration; never synthesize a complete long lesson.
    narration: str = Field(min_length=1, max_length=600, pattern=r"\S")
    language: VoiceLanguage = "hinglish"
    cacheable: bool = False
    segment: SegmentPlan | None = None
    board: BoardDocument | None = None
    playbackScope: PlaybackScope | None = None

    @model_validator(mode="after")
    def synchronized_request(self):
        if (self.segment is None) != (self.board is None):
            raise ValueError("Synchronized synthesis requires both segment and board")
        if self.segment is not None and self.segment.narration != self.narration:
            raise ValueError("Synthesis narration must exactly match segment narration")
        if self.playbackScope is not None and self.segment is None:
            raise ValueError("Session playback requires the validated segment and board")
        return self


class CharacterAlignment(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    characters: list[str] = Field(min_length=1, max_length=2400)
    character_start_times_seconds: list[float] = Field(min_length=1, max_length=2400)
    character_end_times_seconds: list[float] = Field(min_length=1, max_length=2400)

    @model_validator(mode="after")
    def coherent(self):
        starts, ends = self.character_start_times_seconds, self.character_end_times_seconds
        if len(self.characters) != len(starts) or len(starts) != len(ends):
            raise ValueError("Alignment arrays must have equal lengths")
        if any(not char or len(char) > 16 for char in self.characters):
            raise ValueError("Invalid character entry")
        if any(not math.isfinite(t) or t < 0 or t > 60 for t in [*starts, *ends]):
            raise ValueError("Alignment times must be finite and within 60 seconds")
        if any(end < start for start, end in zip(starts, ends, strict=True)):
            raise ValueError("Alignment ends must follow starts")
        if starts != sorted(starts) or ends != sorted(ends):
            raise ValueError("Alignment times must be monotonic")
        return self


class ProviderSpeech(BaseModel):
    model_config = ConfigDict(strict=True)

    audio_base64: str = Field(min_length=4, max_length=2_000_000)
    alignment: CharacterAlignment
    normalized_alignment: CharacterAlignment | None = None

    @field_validator("audio_base64")
    @classmethod
    def valid_audio(cls, value):
        try:
            audio = base64.b64decode(value, validate=True)
        except (ValueError, binascii.Error) as error:
            raise ValueError("Invalid audio encoding") from error
        if not audio or not (
            audio.startswith(b"ID3")
            or (len(audio) > 1 and audio[0] == 255 and audio[1] & 224 == 224)
        ):
            raise ValueError("Expected MP3 audio")
        return value


class SynthesizedSpeech(ProviderSpeech):
    model_config = ConfigDict(extra="forbid", strict=True)

    protocolVersion: Literal["synthesis.v1"]
    mimeType: Literal["audio/mpeg"]
    provider: Literal["elevenlabs"]
    timeline: DrawingTimeline | None = None
    playbackId: Identifier | None = None
