"""Authored alignment, no provider calls/audio recordings or guessed live timing."""

import json
from copy import deepcopy

import httpx2 as httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.board.reducer import empty_board, execute_commands
from app.config import REPO_ROOT, Settings
from app.main import create_app
from app.narration import phrase_span
from app.schemas.board import BoardDocument
from app.schemas.speech import CharacterAlignment, SynthesisRequest
from app.schemas.teaching import SegmentPlan
from app.schemas.timeline import DrawingTimeline
from app.services.timeline import generate_timeline


def alignment(text):
    return CharacterAlignment(
        characters=list(text),
        character_start_times_seconds=[i / 10 for i in range(len(text))],
        character_end_times_seconds=[(i + 1) / 10 for i in range(len(text))],
    )


def circle(index=0):
    return {
        "type": "draw_circle",
        "commandId": f"action-{index}",
        "id": f"object-{index}",
        "data": {"kind": "circle", "x": 300, "y": 300, "radius": 100},
    }


def plan(text, phrases):
    return SegmentPlan(
        narration=text,
        operations=[circle(i) for i in range(len(phrases))],
        cues=[
            {
                "cueId": f"cue-{i}",
                "phrase": phrase,
                "occurrence": occurrence,
                "edge": edge,
                "operationIndices": [i],
            }
            for i, (phrase, occurrence, edge) in enumerate(phrases)
        ],
        isFinal=True,
    )


@pytest.mark.parametrize(
    "text,phrase,occurrence,expected",
    [
        ("Circle, circle!", "CIRCLE", 2, (8, 14)),
        ("circle—radius", "circle radius", 1, (0, 13)),
        ("Caf\u00e9 then cafe\u0301", "CAFÉ", 2, (10, 15)),
        ("केंद्र, फिर केंद्र।", "केंद्र", 2, (12, 18)),
        ("圆心，然后画半径。", "半径", 1, (6, 8)),
        ("center 😀 center", "center", 2, (9, 15)),
    ],
)
def test_unicode_original_codepoint_spans(text, phrase, occurrence, expected):
    assert phrase_span(text, phrase, occurrence) == expected


def test_repeated_phrase_edges_duration_and_dependency_order():
    text = "Circle, circle. Radius!"
    segment = plan(text, [("circle", 1, "start"), ("circle", 2, "end")])
    result = generate_timeline(segment, alignment(text), BoardDocument(**empty_board()))
    assert [event.startTimeSeconds for event in result.events] == [0, 1.4]
    assert result.events[0].durationSeconds == 0.7
    assert result.events[1].actionId == "action-1"
    assert result.events[1].objectId == "object-1"
    backwards = plan(text, [("circle", 2, "start"), ("circle", 1, "start")])
    with pytest.raises(ValueError, match="dependency order"):
        generate_timeline(backwards, alignment(text), BoardDocument(**empty_board()))


def test_equal_timestamp_stable_order_and_end_duration_clamp():
    segment = plan("Circle", [("Circle", 1, "end"), ("Circle", 1, "end")])
    result = generate_timeline(segment, alignment("Circle"), BoardDocument(**empty_board()))
    assert [event.operationIndex for event in result.events] == [0, 1]
    assert all(
        event.startTimeSeconds == 0.6 and event.durationSeconds == 0 for event in result.events
    )


def test_original_alignment_canonical_equivalence_graphemes_and_strict_mismatch():
    segment = plan("café", [("café", 1, "end")])
    assert (
        generate_timeline(segment, alignment("cafe\u0301"), BoardDocument(**empty_board()))
        .events[0]
        .startTimeSeconds
        == 0.5
    )
    clustered = CharacterAlignment(
        characters=["ca", "fé"],
        character_start_times_seconds=[0, 0.2],
        character_end_times_seconds=[0.2, 0.4],
    )
    assert (
        generate_timeline(segment, clustered, BoardDocument(**empty_board()))
        .events[0]
        .startTimeSeconds
        == 0.4
    )
    with pytest.raises(ValueError, match="does not match"):
        generate_timeline(segment, alignment("cafe"), BoardDocument(**empty_board()))
    numeric = plan("12", [("12", 1, "start")])
    with pytest.raises(ValueError, match="does not match"):
        generate_timeline(numeric, alignment("twelve"), BoardDocument(**empty_board()))


def test_missing_anchors_alignment_and_invalid_complete_timeline():
    with pytest.raises(ValueError, match="absent"):
        plan("center", [("radius", 1, "start")])
    with pytest.raises(ValueError, match="spoken"):
        phrase_span("hello", "...", 1)
    with pytest.raises(ValidationError):
        CharacterAlignment(
            characters=[], character_start_times_seconds=[], character_end_times_seconds=[]
        )
    segment = plan("circle", [("circle", 1, "start")])
    result = generate_timeline(segment, alignment("circle"), BoardDocument(**empty_board()))
    for mutate in [
        lambda data: data["events"][0].update(actionId="wrong"),
        lambda data: data["events"][0].update(objectId="wrong"),
        lambda data: data["events"][0].update(operationIndex=1),
        lambda data: data["events"][0].update(durationSeconds=1),
        lambda data: data["events"][0].update(startTimeSeconds=float("nan")),
    ]:
        data = deepcopy(result.model_dump())
        mutate(data)
        with pytest.raises(ValidationError):
            DrawingTimeline.model_validate(data)


def test_request_pairing_and_narration_identity():
    segment = plan("circle", [("circle", 1, "start")]).model_dump()
    for body in [
        {"narration": "circle", "segment": segment},
        {"narration": "circle", "board": empty_board()},
        {"narration": "different", "segment": segment, "board": empty_board()},
    ]:
        with pytest.raises(ValidationError):
            SynthesisRequest(**body)


def test_synthesis_timeline_cache_is_bound_to_current_plan_and_validates_before_audio():
    settings = Settings(
        _env_file=None, elevenlabs_api_key="key", elevenlabs_voice_id="voice", tts_cache_entries=1
    )
    calls = []
    with TestClient(create_app(settings)) as client:
        service = client.app.state.tts
        client.portal.call(service.client.aclose)

        def handler(request):
            calls.append(1)
            text = json.loads(request.content)["text"]
            return httpx.Response(
                200,
                json={
                    "audio_base64": "SUQzAAAA",
                    "alignment": alignment(text).model_dump(),
                },
            )

        service.client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        segment = plan("circle radius", [("circle", 1, "start")])
        body = {
            "narration": segment.narration,
            "segment": segment.model_dump(),
            "board": empty_board(),
            "cacheable": True,
        }
        first = client.post("/api/voice/synthesize", json=body)
        assert first.status_code == 200
        assert first.json()["timeline"]["events"][0]["startTimeSeconds"] == 0
        body["segment"]["cues"][0]["phrase"] = "radius"
        second = client.post("/api/voice/synthesize", json=body)
        assert second.status_code == 200
        assert second.json()["timeline"]["events"][0]["startTimeSeconds"] == 0.7
        assert len(calls) == 1
        body["segment"]["operations"][0]["id"] = None
        assert client.post("/api/voice/synthesize", json=body).status_code == 422
        body["segment"]["operations"] = [
            {
                "type": "erase_object",
                "commandId": "erase",
                "objectId": "missing",
            }
        ]
        response = client.post("/api/voice/synthesize", json=body)
        assert response.status_code == 422
        assert len(calls) == 1


def test_shared_timeline_fixture_contract():
    fixture = json.loads((REPO_ROOT / "fixtures/timeline.json").read_text(encoding="utf-8"))
    for timeline in fixture["valid"]:
        DrawingTimeline.model_validate(timeline)
    for timeline in fixture["invalid"]:
        with pytest.raises(ValidationError):
            DrawingTimeline.model_validate(timeline)


def test_rejects_already_applied_action_before_synthesis():
    segment = plan("circle", [("circle", 1, "start")])
    snapshot = execute_commands(empty_board(), [circle()])
    with pytest.raises(ValueError, match="already belong"):
        generate_timeline(segment, alignment("circle"), BoardDocument(**snapshot))


def test_shared_normalized_phrase_fixture():
    fixture = json.loads((REPO_ROOT / "fixtures/narration.json").read_text(encoding="utf-8"))
    for case in fixture["valid"]:
        span = phrase_span(case["narration"], case["phrase"], case["occurrence"])
        assert list(span) == case["span"]
    for case in fixture["invalid"]:
        with pytest.raises(ValueError):
            phrase_span(case["narration"], case["phrase"], case["occurrence"])
