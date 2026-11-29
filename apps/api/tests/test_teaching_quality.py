import asyncio
import json
from copy import deepcopy

import pytest

from app.board.reducer import empty_board, execute_commands
from app.config import REPO_ROOT, Settings
from app.evaluate_teaching import evaluate
from app.providers.teaching import GeminiPlanner, ProviderFailure
from app.schemas.teaching import CreateSession, SegmentPlan
from app.services.teaching import TeachingService
from app.services.teaching_quality import TeachingValidationError, validate_teaching


def visual_plan():
    return {
        "narration": "Let's draw a sorted array so we can compare the target with visible values.",
        "operations": [
            {
                "type": "draw_rectangle",
                "commandId": "draw",
                "id": "array",
                "data": {"kind": "rectangle", "x": 100, "y": 200, "width": 160, "height": 70},
                "semantic": {"label": "sorted array", "role": "binary_search"},
            }
        ],
        "isFinal": False,
        "cues": [{"cueId": "array-cue", "phrase": "draw a sorted array", "operationIndices": [0]}],
        "teaching": {
            "conceptId": "sorted_order",
            "prerequisiteConceptIds": [],
            "visualPurpose": "so we can compare the target with visible values",
        },
    }


@pytest.mark.parametrize(
    "violation,code",
    [
        ("missing_cues", "missing_triggers"),
        ("missing_purpose", "missing_visual_purpose"),
        ("bad_phrase", "invalid_triggers"),
        ("unknown_reference", "invalid_object_reference"),
        ("unsupported", "unsupported_action"),
        ("destructive", "unsupported_action"),
        ("paragraph", "board_paragraph"),
        ("duplicate", "duplicate_visual"),
        ("prerequisite", "prerequisite_order"),
        ("markup", "speech_markup"),
    ],
)
def test_real_validation_repairs_specific_failure_without_committing(violation, code):
    async def scenario():
        settings = Settings(
            _env_file=None, app_mode="live", gemini_api_key="test", gemini_model="test"
        )
        service = TeachingService(settings)
        session = await service.create(
            CreateSession(requestId="11111111-1111-1111-1111-111111111111")
        )
        record = service.get(session["id"])
        correct = visual_plan()
        if violation in {"duplicate", "destructive"}:
            record.board = execute_commands(empty_board(), correct["operations"])
            correct["operations"] = [
                {
                    "type": "highlight_object",
                    "commandId": "highlight",
                    "objectId": "array",
                    "active": True,
                }
            ]
        invalid = visual_plan() if violation == "duplicate" else deepcopy(correct)
        if violation == "missing_cues":
            invalid["cues"] = []
        if violation == "missing_purpose":
            invalid.pop("teaching")
        if violation == "bad_phrase":
            invalid["cues"][0]["phrase"] = "not in narration"
        if violation == "unknown_reference":
            invalid["operations"] = [
                {
                    "type": "highlight_object",
                    "commandId": "highlight",
                    "objectId": "ghost",
                    "active": True,
                }
            ]
        if violation == "unsupported":
            invalid["operations"][0]["type"] = "PRIVATE_MODEL_OUTPUT"
        if violation == "destructive":
            invalid["operations"] = [
                {"type": "erase_object", "commandId": "erase", "objectId": "array"}
            ]
        if violation == "paragraph":
            invalid["operations"] = [
                {
                    "type": "write_text",
                    "commandId": "text",
                    "id": "paragraph",
                    "data": {
                        "kind": "text",
                        "x": 100,
                        "y": 200,
                        "width": 400,
                        "height": 120,
                        "fontSize": 20,
                        "text": "long explanation " * 10,
                    },
                    "semantic": {"label": "explanation", "role": "text"},
                }
            ]
        if violation == "prerequisite":
            invalid["teaching"]["conceptId"] = "halving_and_target"
        if violation == "markup":
            invalid["narration"] += " $x^2$"
        turn = {
            "id": "turn",
            "question": "Explain binary search",
            "student": "student",
            "segments": [],
            "projected": record.board,
            "operations": 0,
        }
        context = service.context(record, turn)
        before = deepcopy(record.board)
        payloads = []

        def transport(payload):
            payloads.append(payload)
            return json.dumps(invalid if len(payloads) == 1 else correct)

        planner = GeminiPlanner(settings, transport)
        plan, projected = planner.next(context, lambda p: service.prepare(p, record, turn))
        assert len(payloads) == 2
        feedback = json.loads(payloads[1]["input"].split("\nRepair JSON:\n")[1])
        assert feedback["code"] == code and feedback["hint"]
        assert "PRIVATE_MODEL_OUTPUT" not in payloads[1]["input"]
        assert record.board == before and projected["revision"] > record.board["revision"]
        assert plan.cues and plan.teaching
        await service.close()

    asyncio.run(scenario())


def test_exhausted_repair_is_bounded():
    plan = visual_plan()
    plan["cues"] = []
    calls = []

    def invalid(payload):
        calls.append(payload)
        return json.dumps(plan)

    planner = GeminiPlanner(
        Settings(_env_file=None, gemini_api_key="test", gemini_model="test"), invalid
    )
    with pytest.raises(ProviderFailure, match="after one repair"):
        planner.next({}, lambda p: p)
    assert len(calls) == 2


def test_trigger_order_and_undelivered_prerequisites():
    plan = visual_plan()
    plan["operations"].append(
        {"type": "highlight_object", "commandId": "highlight", "objectId": "array", "active": True}
    )
    plan["cues"] = [
        {"cueId": "late", "phrase": "visible values", "operationIndices": [0]},
        {"cueId": "early", "phrase": "draw a sorted array", "operationIndices": [1]},
    ]
    with pytest.raises(TeachingValidationError, match="trigger_order"):
        validate_teaching(SegmentPlan.model_validate(plan), {})
    plan = visual_plan()
    plan["teaching"]["prerequisiteConceptIds"] = ["queued_only"]
    with pytest.raises(TeachingValidationError, match="unintroduced_prerequisite"):
        validate_teaching(SegmentPlan.model_validate(plan), {})


def test_evaluation_dataset_against_current_fixture_generation():
    report = asyncio.run(evaluate())
    assert report["mode"] == "fixture" and report["passed"] == report["total"] == 8, report
    baseline = json.loads((REPO_ROOT / "fixtures/evaluation/teaching-baseline.json").read_text())
    assert baseline["passed"] == 0
    assert {f["criterion"] for case in baseline["cases"] for f in case["failures"]} == {
        "explicit_visual_purpose",
        "brief_board_labels",
    }
