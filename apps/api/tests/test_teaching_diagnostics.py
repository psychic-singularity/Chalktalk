import asyncio
import json
from copy import deepcopy
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.board.reducer import empty_board, execute_commands
from app.config import Settings
from app.providers.openrouter import FORMAT_EXAMPLE, OpenRouterPlanner
from app.providers.teaching import repair_feedback
from app.schemas.teaching import CreateSession, Delivery, Question, SegmentPlan
from app.services.teaching import TeachingService
from app.services.teaching_quality import TeachingValidationError, validate_teaching


@pytest.mark.parametrize("recover", [True, False])
@pytest.mark.parametrize(
    "violation,code",
    [
        ("source", "invalid_source_reference"),
        ("evidence", "invalid_student_evidence"),
        ("revision", "invalid_object_revision"),
    ],
)
def test_real_scene_failures_get_specific_repair_and_public_codes(violation, code, recover, caplog):
    async def scenario():
        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="PRIVATE_KEY")
        calls = []
        correct = {
            "narration": "BFS visits nodes level by level.",
            "operations": [],
            "isFinal": True,
        }
        invalid = deepcopy(correct)
        if violation == "source":
            invalid["sourceReferences"] = [{"documentId": "invented", "page": 1, "chunkId": "fake"}]
        elif violation == "evidence":
            invalid["learnerUpdate"] = {
                "conceptId": "bfs",
                "understanding": "demonstrated",
                "misconception": None,
                "evidenceMessageId": "invented",
                "evidenceQuote": "PRIVATE_STUDENT_TEXT",
            }
        else:
            correct = deepcopy(FORMAT_EXAMPLE)
            correct["isFinal"], correct["continuation"] = True, "complete"
            correct["operations"] = [
                {
                    "type": "highlight_object",
                    "commandId": "visit",
                    "objectId": "example-cell",
                    "active": True,
                }
            ]
            invalid = deepcopy(correct)
            invalid["operations"][0]["expectedRevision"] = 99

        def transport(payload):
            calls.append(payload)
            if len(calls) == 2:
                feedback = json.loads(
                    payload["messages"][-1]["content"].split("\nRepair JSON:\n")[1]
                )
                assert feedback["code"] == code
                assert feedback["path"] != "segment"
            return json.dumps(correct if recover and len(calls) == 2 else invalid)

        service = TeachingService(settings, OpenRouterPlanner(settings, transport))
        session = await service.create(CreateSession(requestId=str(uuid4())))
        record = service.get(session["id"])
        if violation == "revision":
            record.board = execute_commands(empty_board(), FORMAT_EXAMPLE["operations"])
        before = deepcopy(record.board)
        turn = await service.question(
            record.id,
            Question(
                requestId=str(uuid4()),
                baseRevision=record.board["revision"],
                question="Explain bfs in graph PRIVATE_STUDENT_TEXT",
            ),
        )
        await asyncio.gather(*list(service.tasks))
        view = service.turn_view(record, turn["turnId"])
        assert len(calls) == 2 and record.board == before
        if recover:
            assert len(view["segments"]) == 1 and view["error"] is None
            await service.deliver(
                record.id,
                Delivery(
                    requestId=str(uuid4()),
                    baseRevision=record.board["revision"],
                    turnId=turn["turnId"],
                    epoch=record.epoch,
                    segmentIndex=0,
                ),
            )
        else:
            assert view["error"]["code"] == code
            assert code in view["error"]["message"]
            assert not view["segments"] and record.active is None
        await service.close()

    asyncio.run(scenario())
    assert code in caplog.text
    assert "PRIVATE" not in caplog.text


def test_programming_error_is_not_retried_as_a_model_failure(caplog):
    async def scenario():
        calls = []

        def transport(payload):
            calls.append(payload)
            return json.dumps({"narration": "One step.", "operations": [], "isFinal": True})

        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="test")
        service = TeachingService(settings, OpenRouterPlanner(settings, transport))

        def broken_prepare(*args):
            raise KeyError("PRIVATE_INTERNAL_DETAILS")

        service.prepare = broken_prepare
        session = await service.create(CreateSession(requestId=str(uuid4())))
        record = service.get(session["id"])
        turn = await service.question(
            record.id, Question(requestId=str(uuid4()), baseRevision=0, question="Explain BFS")
        )
        await asyncio.gather(*list(service.tasks))
        view = service.turn_view(record, turn["turnId"])
        assert len(calls) == 1
        assert view["error"]["code"] == "teaching_internal_error"
        assert "PRIVATE" not in view["error"]["message"]
        await service.close()

    asyncio.run(scenario())
    assert "PRIVATE" not in caplog.text


def test_schema_feedback_exposes_safe_field_paths_without_echoing_input_or_extra_keys():
    with pytest.raises(ValidationError) as error:
        SegmentPlan.model_validate(
            {
                "narration": "PRIVATE_CONTENT",
                "operations": [],
                "isFinal": "PRIVATE_BAD_VALUE",
                "PRIVATE_EXTRA_KEY": "PRIVATE_VALUE",
            }
        )
    feedback = repair_feedback(error.value)
    assert feedback["path"] == "isFinal"
    assert feedback["issues"][0]["type"] == "bool_type"
    assert "PRIVATE" not in json.dumps(feedback)


@pytest.mark.parametrize("committed", [True, False])
def test_duplicate_feedback_points_to_actual_existing_object_without_echoing_ids(committed):
    plan = deepcopy(FORMAT_EXAMPLE)
    plan["operations"][0]["id"] = "PRIVATE_LOCAL_ID"
    if committed:
        board = execute_commands(empty_board(), FORMAT_EXAMPLE["operations"])
        board["objects"][0]["id"] = "PRIVATE_COMMITTED_ID"
        expected = "board.objects.0.id"
    else:
        board = empty_board()
        plan["operations"].append({**deepcopy(plan["operations"][0]), "id": "PRIVATE_SECOND_ID"})
        plan["cues"][0]["operationIndices"] = [0, 1]
        expected = "operations.0.id"
    with pytest.raises(TeachingValidationError) as error:
        validate_teaching(SegmentPlan.model_validate(plan), {"board": board})
    assert error.value.code == "duplicate_visual"
    assert expected in error.value.hint and "PRIVATE" not in error.value.hint
