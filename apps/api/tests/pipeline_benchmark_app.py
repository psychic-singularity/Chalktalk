"""Controlled local benchmark, never production/live provider traffic.

Run from apps/api: python -m uvicorn tests.pipeline_benchmark_app:app --port 8013.
Authored fixtures, artificial provider/wire delays and silent MP3 only.
"""

import asyncio
import base64
import time

import httpx2 as httpx

from app.config import Settings
from app.main import create_app

LLM_DELAY_SECONDS = 0.250
TTS_DELAY_SECONDS = 0.400
WIRE_DELAY_SECONDS = 0.030
FRAME = bytes([0xFF, 0xFB, 0x90, 0x00]) + bytes(413)
AUDIO = base64.b64encode(FRAME * 64).decode("ascii")

app = create_app(
    Settings(
        _env_file=None,
        app_mode="fixture",
        elevenlabs_api_key="benchmark-mock-key",
        elevenlabs_voice_id="benchmark-mock-voice",
        cors_allowed_origins=["http://127.0.0.1:3013"],
    )
)
samples = {"llmMs": [], "ttsMs": [], "ttsCalls": 0, "llmCalls": 0, "httpCalls": {}}
generate = app.state.teaching.generate


async def delayed_generate(session, turn):
    start = time.perf_counter()
    samples["llmCalls"] += 1
    await asyncio.sleep(LLM_DELAY_SECONDS)
    await generate(session, turn)
    samples["llmMs"].append((time.perf_counter() - start) * 1000)


app.state.teaching.generate = delayed_generate


async def mock_tts(request):
    import json

    start = time.perf_counter()
    samples["ttsCalls"] += 1
    await asyncio.sleep(TTS_DELAY_SECONDS)
    characters = list(json.loads(request.content)["text"])
    alignment = {
        "characters": characters,
        # Prescribed test times, not estimates of real speech timing.
        "character_start_times_seconds": [0.2] * len(characters),
        "character_end_times_seconds": [1.0] * len(characters),
    }
    samples["ttsMs"].append((time.perf_counter() - start) * 1000)
    return httpx.Response(
        200,
        json={"audio_base64": AUDIO, "alignment": alignment, "normalized_alignment": None},
    )


# Nothing can reach a real provider, even if a local user has credentials configured.
app.state.tts.client = httpx.AsyncClient(transport=httpx.MockTransport(mock_tts))


@app.middleware("http")
async def controlled_wire_delay(request, call_next):
    if request.url.path.startswith("/api/"):
        key = f"{request.method} {request.url.path.split('/')[-1]}"
        samples["httpCalls"][key] = samples["httpCalls"].get(key, 0) + 1
        await asyncio.sleep(WIRE_DELAY_SECONDS)
    return await call_next(request)


@app.get("/benchmark/samples")
async def benchmark_samples():
    return {"provenance": "Authored fixtures with controlled delays; no live providers", **samples}
