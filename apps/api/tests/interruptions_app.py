"""Opt-in M5 browser fixture: authored silent audio and controlled request delays.

Run from apps/api: python -m uvicorn tests.interruptions_app:app --port 8014.
Never reads provider credentials or sends live inference, recognition or synthesis.
"""

import asyncio
import base64
import json

import httpx2 as httpx
from fastapi import Request

from app.config import Settings
from app.main import create_app
from app.services import teaching as teaching_module

app = create_app(
    Settings(
        _env_file=None,
        app_mode="fixture",
        elevenlabs_api_key="authored-test-key",
        elevenlabs_voice_id="authored-test-voice",
        cors_allowed_origins=["http://127.0.0.1:3014"],
    )
)
controls = {"generationDelaySeconds": 0.0, "ttsDelaySeconds": 0.0}
counts = {"generationStarted": 0, "ttsStarted": 0}
original_generate = app.state.teaching.generate
original_fixture = teaching_module.fixture_plan


def fixture_with_visible_strokes(context):
    plan = original_fixture(context)
    for operation in plan.operations:
        if hasattr(operation, "durationMs"):
            operation.durationMs = 4000
    return plan


teaching_module.fixture_plan = fixture_with_visible_strokes


async def delayed_generate(session, turn):
    counts["generationStarted"] += 1
    await asyncio.sleep(controls["generationDelaySeconds"])
    return await original_generate(session, turn)


app.state.teaching.generate = delayed_generate
frame = bytes([0xFF, 0xFB, 0x90, 0x00]) + bytes(413)
silent_mp3 = base64.b64encode(frame * 400).decode("ascii")


async def mock_tts(request):
    counts["ttsStarted"] += 1
    await asyncio.sleep(controls["ttsDelaySeconds"])
    characters = list(json.loads(request.content)["text"])
    # Prescribed synthetic timing, never inferred speech timing. The track is silent.
    alignment = {
        "characters": characters,
        "character_start_times_seconds": [0.25] * len(characters),
        "character_end_times_seconds": [8.0] * len(characters),
    }
    return httpx.Response(
        200,
        json={"audio_base64": silent_mp3, "alignment": alignment, "normalized_alignment": None},
    )


app.state.tts.client = httpx.AsyncClient(transport=httpx.MockTransport(mock_tts))


@app.post("/test/controls")
async def set_controls(request: Request):
    body = await request.json()
    for key in controls:
        if key in body:
            value = body[key]
            if not isinstance(value, (float, int)) or not 0 <= value <= 10:
                return {"error": "Delay must be within 0–10 seconds"}
            controls[key] = float(value)
    return {"controls": controls, "counts": counts, "provenance": "Silent authored fixtures"}


@app.get("/test/controls")
async def read_controls():
    return {"controls": controls, "counts": counts, "provenance": "Silent authored fixtures"}
