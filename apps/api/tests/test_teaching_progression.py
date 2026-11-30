"""Answer lifecycle regressions through the real bounded OpenRouter adapter."""

import asyncio
import json
import os
from uuid import uuid4

import pytest

from app.config import REPO_ROOT, Settings
from app.providers.openrouter import OpenRouterPlanner
from app.schemas.teaching import CreateSession, Delivery, Question
from app.services.teaching import SessionError, TeachingService

CASES = json.loads((REPO_ROOT / "fixtures/evaluation/interaction-questions.json").read_text())[
    "cases"
]


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["question"])
@pytest.mark.parametrize(
    "defect", ["repeated_check", "missing_answer_assessment", "invalid_student_evidence"]
)
def test_answer_repairs_then_advances_without_recreating_diagram(case, defect):
    async def run():
        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="test")
        contexts, repairs = [], []

        def transport(payload):
            context, _ = json.JSONDecoder().raw_decode(
                payload["messages"][1]["content"].split("Teaching context JSON:\n")[1]
            )
            contexts.append(context)
            answering = bool(context["responseToMessageId"])
            if answering:
                schema = payload["response_format"]["json_schema"]["schema"]
                assert "learnerUpdate" in schema["required"]
                assert schema["properties"]["learnerUpdate"] == {"$ref": "#/$defs/LearnerUpdate"}
                assert schema["$defs"]["LearnerUpdate"]["properties"]["evidenceMessageId"][
                    "enum"
                ] == [context["studentMessageId"]]
            repair = answering and sum(bool(c["responseToMessageId"]) for c in contexts) > 1
            if repair:
                repairs.append(payload["messages"][-1]["content"])
            check = "Which object should we consider next?"
            plan = {
                "narration": "Let's mark the starting object to anchor the example.",
                "visualActions": []
                if answering
                else [
                    {"action": "ensure_node", "key": "start", "label": "Start", "shape": "circle"}
                ],
                "teaching": {
                    "conceptId": "starting_example",
                    "visualPurpose": "Let's mark the starting object to anchor the example.",
                },
                "check": None if answering and repair else check,
                "continuation": "complete" if answering and repair else "awaiting_answer",
            }
            if answering:
                plan["narration"] = (
                    "Correct, the starting object comes first. Next, compare its neighbors."
                )
                plan["teaching"]["visualPurpose"] = "Correct, the starting object comes first."
                if defect != "missing_answer_assessment" or repair:
                    plan["learnerUpdate"] = {
                        "conceptId": "starting_example",
                        "understanding": "demonstrated",
                        "misconception": None,
                        "evidenceMessageId": context["studentMessageId"],
                        "evidenceQuote": context["question"],
                    }
                    if defect == "invalid_student_evidence" and not repair:
                        plan["learnerUpdate"]["misconception"] = "suspected"
                        plan["learnerUpdate"]["description"] = None
            if repair and defect == "invalid_student_evidence":
                assert "learnerUpdate.description" in payload["messages"][-1]["content"]
                assert "never invent evidence" in payload["messages"][-1]["content"]
            return json.dumps(plan)

        service = TeachingService(settings, OpenRouterPlanner(settings, transport))
        try:
            view = await service.create(CreateSession(requestId=str(uuid4())))
            record = service.get(view["id"])

            async def turn(text, **options):
                result = await service.question(
                    record.id,
                    Question(
                        requestId=str(uuid4()),
                        baseRevision=record.board["revision"],
                        question=text,
                        **options,
                    ),
                )
                await asyncio.gather(*list(service.tasks))
                return record.turns[result["turnId"]]

            async def deliver(t):
                assert t["status"] == "complete", t["error"]
                return await service.deliver(
                    record.id,
                    Delivery(
                        requestId=str(uuid4()),
                        baseRevision=record.board["revision"],
                        turnId=t["id"],
                        epoch=t["epoch"],
                        segmentIndex=0,
                    ),
                )

            initial = await turn(case["question"])
            assert record.pending_check is None  # Queued checks are not answerable.
            view = await deliver(initial)
            pending = view["pendingCheckId"]
            board = record.board
            answer = await turn("Start", intent="auto")
            assert answer["responseToMessageId"] == pending
            assert contexts[-1]["summary"]["answeringCheck"] == initial["segments"][0]["check"]
            assert record.pending_check == pending and record.concepts == {}
            view = await deliver(answer)
            assert view["pendingCheckId"] is None
            assert record.board == board
            assert len(repairs) == 1 and defect in repairs[0]
            assert view["concepts"][0]["understanding"] == "demonstrated"
            with pytest.raises(SessionError, match="Answer a delivered check"):
                await turn("Start again", responseToMessageId=pending)
        finally:
            await service.close()

    asyncio.run(run())


def test_explicit_question_does_not_answer_pending_check_and_failure_preserves_it():
    async def run():
        settings = Settings(_env_file=None, app_mode="fixture")
        service = TeachingService(settings)
        try:
            view = await service.create(CreateSession(requestId=str(uuid4())))
            record = service.get(view["id"])
            record.pending_check = "pending"
            # Question intent never adopts a pending check. Legacy omitted intent is compatible.
            for options in ({"intent": "question"}, {}):
                result = await service.question(
                    record.id,
                    Question(
                        requestId=str(uuid4()),
                        baseRevision=0,
                        question="Explain binary tree",
                        **options,
                    ),
                )
                t = record.turns[result["turnId"]]
                assert t["responseToMessageId"] is None
                service.fail(record, t, "test_failure", "Synthetic failure")
                assert record.pending_check == "pending"
                await asyncio.gather(*list(service.tasks))
        finally:
            await service.close()

    asyncio.run(run())


@pytest.mark.skipif(
    os.getenv("RUN_OPENROUTER_INTERACTION_SMOKE") != "1",
    reason="Opt-in synthetic live answer smoke; requires server-only OpenRouter key",
)
def test_optional_live_answer_to_authored_graph_check():
    """Seed an explicitly authored scene, then use the configured live model for its answer."""

    async def run():
        settings = Settings(app_mode="live", teaching_provider="openrouter")
        if not settings.openrouter_api_key:
            pytest.skip("OPENROUTER_API_KEY is required")
        service = TeachingService(settings)
        real_transport = service.planner.transport
        source = json.loads((REPO_ROOT / "fixtures/visual-actions.json").read_text())
        graph = next(case for case in source["cases"] if case["id"] == "traversal")
        reason = "A ko process karke frontier dekhein."
        check = "A ke baad frontier mein kaun se nodes hain?"
        service.planner.transport = lambda _: json.dumps(
            {
                "narration": reason + " " + check,
                "visualActions": graph["stages"][0][:-1] + graph["stages"][1],
                "teaching": {"conceptId": "graph_start", "visualPurpose": reason},
                "continuation": "awaiting_answer",
                "check": check,
            }
        )
        try:
            view = await service.create(CreateSession(requestId=str(uuid4()), language="hinglish"))
            record = service.get(view["id"])
            seeded = await service.question(
                record.id,
                Question(
                    requestId=str(uuid4()), baseRevision=0, question="Explain an example graph walk"
                ),
            )
            await asyncio.gather(*list(service.tasks))
            initial = record.turns[seeded["turnId"]]
            assert initial["status"] == "complete", initial["error"]
            await service.deliver(
                record.id,
                Delivery(
                    requestId=str(uuid4()),
                    baseRevision=0,
                    turnId=initial["id"],
                    epoch=initial["epoch"],
                    segmentIndex=0,
                ),
            )
            service.planner.transport = real_transport
            answer = await service.question(
                record.id,
                Question(
                    requestId=str(uuid4()),
                    baseRevision=record.board["revision"],
                    question="B aur C frontier mein hain.",
                    intent="auto",
                ),
            )
            await asyncio.gather(*list(service.tasks))
            turn = record.turns[answer["turnId"]]
            assert turn["status"] != "failed", turn["error"]
            segment = turn["segments"][0]
            assert segment["learnerUpdate"] and segment["check"] != check
            assert segment["learnerUpdate"]["evidenceMessageId"] == turn["student"]
            assert segment["learnerUpdate"]["evidenceQuote"] in turn["question"]
            await service.deliver(
                record.id,
                Delivery(
                    requestId=str(uuid4()),
                    baseRevision=record.board["revision"],
                    turnId=turn["id"],
                    epoch=turn["epoch"],
                    segmentIndex=0,
                ),
            )
            assert record.concepts
        finally:
            await service.close()

    asyncio.run(run())
