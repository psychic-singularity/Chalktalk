"""Raw browser audio in; multipart provider audio out. Recordings stay in memory."""

import asyncio

from fastapi import APIRouter, Request

from app.schemas.speech import SynthesisRequest, SynthesizedSpeech
from app.schemas.voice import Transcription, VoiceLanguage
from app.services.teaching import SessionError

MAX_AUDIO_BYTES = 2 * 1024 * 1024
router = APIRouter()


@router.post(
    "/synthesize",
    response_model=SynthesizedSpeech,
    response_model_exclude_unset=True,
    max_body_size=1_200_000,
)
async def synthesize(body: SynthesisRequest, request: Request):
    origin = request.headers.get("origin")
    if origin and origin not in request.app.state.settings.cors_allowed_origins:
        raise SessionError(403, "voice_origin", "Speech synthesis is not allowed from this origin.")
    teaching = request.app.state.teaching
    turn = await teaching.validate_playback(body)
    task = asyncio.create_task(request.app.state.tts.synthesize(body))
    if turn is not None:
        turn.setdefault("speechTasks", set()).add(task)
    try:
        speech = await task
    except asyncio.CancelledError as error:
        raise SessionError(409, "playback_cancelled", "Audio request was interrupted.") from error
    finally:
        if turn is not None:
            turn["speechTasks"].discard(task)
    if await request.is_disconnected():
        raise SessionError(409, "playback_cancelled", "Audio request was cancelled.")
    return await teaching.register_playback(body, speech)


def audio_format(mime: str, audio: bytes) -> str:
    """Check MIME and container signature; provider validates the actual audio codec."""
    if mime == "audio/webm" and audio.startswith(b"\x1aE\xdf\xa3"):
        return "webm"
    if mime == "audio/ogg" and audio.startswith(b"OggS"):
        return "ogg"
    if mime in {"audio/mp4", "audio/x-m4a"} and audio[4:8] == b"ftyp":
        return "m4a"
    if mime in {"audio/wav", "audio/x-wav"} and audio[:4] == b"RIFF" and audio[8:12] == b"WAVE":
        return "wav"
    raise SessionError(415, "voice_format", "Use a WebM, Ogg, MP4/M4A or WAV audio recording.")


@router.post("/transcribe", response_model=Transcription, max_body_size=MAX_AUDIO_BYTES)
async def transcribe(request: Request, language: VoiceLanguage = "hinglish"):
    # CORS alone does not reject cross-origin simple POST requests.
    origin = request.headers.get("origin")
    if origin and origin not in request.app.state.settings.cors_allowed_origins:
        raise SessionError(403, "voice_origin", "Voice input is not allowed from this origin.")
    mime = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if mime not in {
        "audio/webm",
        "audio/ogg",
        "audio/mp4",
        "audio/x-m4a",
        "audio/wav",
        "audio/x-wav",
    }:
        raise SessionError(
            415, "voice_format", "Unsupported audio format. Type your question instead."
        )
    audio = bytearray()
    try:
        async with asyncio.timeout(10):
            async for chunk in request.stream():
                audio.extend(chunk)
                if len(audio) > MAX_AUDIO_BYTES:
                    raise SessionError(
                        413, "voice_too_large", "Recording exceeds 2 MiB. Record a shorter clip."
                    )
    except TimeoutError as error:
        raise SessionError(
            408, "voice_upload_timeout", "Audio upload timed out. Retry or type your question."
        ) from error
    if not audio:
        raise SessionError(
            422, "voice_silence", "No audio recorded. Speak and try again, or type your question."
        )
    extension = audio_format(mime, audio)
    return await request.app.state.transcriber.transcribe(bytes(audio), mime, extension, language)
