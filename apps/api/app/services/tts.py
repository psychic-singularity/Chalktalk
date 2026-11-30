"""One short narrated segment per request; no disk audio, content logs or hidden retries."""

import asyncio
import hashlib
import json
import time
from collections import OrderedDict

import httpx2 as httpx

from app.config import Settings
from app.schemas.speech import ProviderSpeech, SynthesisRequest, SynthesizedSpeech
from app.services.teaching import SessionError
from app.services.timeline import generate_timeline, validate_operations

MAX_RESPONSE_BYTES = 2_500_000
MAX_CACHE_BYTES = 8 * 1024 * 1024


class TTSService:
    def __init__(self, settings: Settings, *, clock=time.monotonic):
        self.settings = settings
        self.clock = clock
        self.client = httpx.AsyncClient(timeout=25, follow_redirects=False, trust_env=False)
        self.active = 0
        self.cache = OrderedDict()
        self.cache_bytes = 0

    def cleanup(self):
        for key, (expiry, size, _) in list(self.cache.items()):
            if expiry <= self.clock():
                self.cache.pop(key)
                self.cache_bytes -= size

    async def close(self):
        self.cache.clear()
        self.cache_bytes = 0
        await self.client.aclose()

    async def synthesize(self, body: SynthesisRequest) -> SynthesizedSpeech:
        if body.segment is not None:
            try:
                validate_operations(body.segment, body.board)
            except ValueError as error:
                raise SessionError(
                    422,
                    "timeline_invalid_operations",
                    "Drawing timeline is invalid. Use text teaching.",
                ) from error
        settings = self.settings
        key = settings.elevenlabs_api_key
        voice = settings.elevenlabs_voice_id
        if key is None or not key.get_secret_value().strip():
            raise SessionError(
                503,
                "tts_unconfigured",
                "Tutor audio key not set (ELEVENLABS_API_KEY). Use text teaching.",
            )
        if not voice:
            raise SessionError(
                503,
                "tts_unconfigured",
                "Tutor voice not set (ELEVENLABS_VOICE_ID). Use text teaching.",
            )
        payload = {"text": body.narration, "model_id": settings.elevenlabs_model}
        language = settings.elevenlabs_language_code
        if language == "auto":
            language = {"en": "en", "hi": "hi", "hinglish": None}[body.language]
        # Official API does not support language_code on Multilingual v2.
        if language and settings.elevenlabs_model != "eleven_multilingual_v2":
            payload["language_code"] = language
        cache_key = hashlib.sha256(
            json.dumps([voice, payload], sort_keys=True).encode()
        ).hexdigest()
        self.cleanup()
        use_cache = body.cacheable and settings.tts_cache_entries > 0
        if use_cache and cache_key in self.cache:
            self.cache.move_to_end(cache_key)
            return self.with_timeline(self.cache[cache_key][2], body)
        if self.active >= 2:
            raise SessionError(429, "tts_busy", "Tutor audio is busy. Wait and try again.")
        self.active += 1
        try:
            async with (
                asyncio.timeout(30),
                self.client.stream(
                    "POST",
                    f"https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps",
                    params={"output_format": "mp3_44100_128"},
                    headers={"xi-api-key": key.get_secret_value()},
                    json=payload,
                ) as response,
            ):
                if response.status_code == 402:
                    raise SessionError(
                        402,
                        "tts_payment_required",
                        "ElevenLabs requires payment or credits for this voice/model. "
                        "Check your plan, credits and voice access, or use text teaching.",
                    )
                if response.status_code == 429:
                    raise SessionError(
                        429, "tts_rate_limit", "Tutor audio is rate limited. Wait and retry."
                    )
                if response.status_code == 404:
                    raise SessionError(
                        502,
                        "tts_configuration_not_found",
                        "ElevenLabs could not find the configured voice/model. Check backend "
                        "ELEVENLABS_VOICE_ID (the voice ID, not its name) and ELEVENLABS_MODEL.",
                    )
                if not response.is_success:
                    raise SessionError(
                        502,
                        "tts_provider_failed",
                        "Tutor audio provider failed. Retry or use text teaching.",
                    )
                raw = bytearray()
                async for chunk in response.aiter_bytes():
                    if len(raw) + len(chunk) > MAX_RESPONSE_BYTES:
                        raise ValueError("Speech response too large")
                    raw.extend(chunk)
            result = ProviderSpeech.model_validate_json(raw)
            speech = SynthesizedSpeech(
                **result.model_dump(),
                protocolVersion="synthesis.v1",
                mimeType="audio/mpeg",
                provider="elevenlabs",
            )
            synchronized = self.with_timeline(speech, body)
            if use_cache:
                size = len(raw)
                if cache_key in self.cache:
                    self.cache_bytes -= self.cache.pop(cache_key)[1]
                while self.cache and (
                    len(self.cache) >= settings.tts_cache_entries
                    or self.cache_bytes + size > MAX_CACHE_BYTES
                ):
                    self.cache_bytes -= self.cache.popitem(last=False)[1][1]
                self.cache[cache_key] = (
                    self.clock() + settings.tts_cache_ttl_seconds,
                    size,
                    speech,
                )
                self.cache_bytes += size
            return synchronized
        except (TimeoutError, httpx.TimeoutException) as error:
            raise SessionError(
                504, "tts_timeout", "Tutor audio timed out. Retry or use text teaching."
            ) from error
        except (ValueError, httpx.HTTPError) as error:
            raise SessionError(
                502,
                "tts_invalid_response",
                "Tutor audio is invalid or unavailable. Retry or use text teaching.",
            ) from error
        finally:
            self.active -= 1

    @staticmethod
    def with_timeline(speech: SynthesizedSpeech, body: SynthesisRequest):
        result = speech.model_copy(deep=True)
        if body.segment is not None:
            try:
                result.timeline = generate_timeline(body.segment, result.alignment, body.board)
            except ValueError as error:
                raise SessionError(
                    502,
                    "timeline_unresolved",
                    "Narration could not be aligned to the drawings. Use text teaching.",
                ) from error
        return result
