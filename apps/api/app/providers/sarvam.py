"""Bounded, cancellable Sarvam REST transport. Never log audio or provider payloads."""

import asyncio

import httpx2 as httpx
from pydantic import ValidationError

from app.config import Settings
from app.schemas.voice import SarvamResponse, Transcription, VoiceLanguage
from app.services.teaching import SessionError


class SarvamTranscriber:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.client = httpx.AsyncClient(timeout=20, follow_redirects=False, trust_env=False)
        self.active = 0

    async def close(self):
        await self.client.aclose()

    async def transcribe(self, audio: bytes, mime: str, extension: str, language: VoiceLanguage):
        key = self.settings.sarvam_api_key
        if key is None or not key.get_secret_value().strip():
            raise SessionError(
                503,
                "voice_unconfigured",
                "Speech input key not set (SARVAM_API_KEY). Type your question.",
            )
        if self.active >= 2:
            raise SessionError(429, "voice_busy", "Voice input is busy. Try again shortly.")
        self.active += 1
        try:
            async with asyncio.timeout(22):
                response = await self.client.post(
                    "https://api.sarvam.ai/speech-to-text",
                    headers={"api-subscription-key": key.get_secret_value()},
                    files={"file": (f"recording.{extension}", audio, mime)},
                    data={
                        "model": self.settings.sarvam_model,
                        "mode": "codemix" if language == "hinglish" else "transcribe",
                        "language_code": {"en": "en-IN", "hi": "hi-IN", "hinglish": "unknown"}[
                            language
                        ],
                    },
                )
            if response.status_code == 429:
                raise SessionError(
                    429, "voice_rate_limit", "Speech service is busy. Try again shortly."
                )
            if response.status_code in {400, 413, 415, 422}:
                raise SessionError(
                    422,
                    "voice_audio_rejected",
                    "Speech service could not read this recording. "
                    "Record a shorter clip or type your question.",
                )
            if not response.is_success:
                raise SessionError(
                    502,
                    "voice_provider_failed",
                    "Speech service is unavailable. Retry or type your question.",
                )
            payload = SarvamResponse.model_validate(response.json())
            text = payload.transcript.strip()
            if not text:
                raise SessionError(
                    422,
                    "voice_silence",
                    "No speech recognized. Speak clearly and retry, or type your question.",
                )
            return Transcription(
                protocolVersion="voice.v1",
                transcript=text,
                languageCode=payload.language_code,
                provider="sarvam",
            )
        except (TimeoutError, httpx.TimeoutException) as from_error:
            raise SessionError(
                504, "voice_timeout", "Speech service timed out. Retry or type your question."
            ) from from_error
        except (httpx.HTTPError, ValueError, ValidationError) as error:
            raise SessionError(
                502,
                "voice_provider_failed",
                "Speech service returned an invalid response. Retry or type your question.",
            ) from error
        finally:
            self.active -= 1
