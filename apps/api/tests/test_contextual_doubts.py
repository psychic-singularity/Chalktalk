"""BFS doubts through real transport/compiler/session boundaries, with authored HTTP only."""

import asyncio
import json
import logging
from copy import deepcopy
from io import BytesIO
from uuid import uuid4

import pytest

from app.config import Settings
from app.providers.openrouter import OpenRouterPlanner, compile_visual_batch
from app.schemas.teaching import CreateSession, Delivery, Interrupt, Question, Resume, SegmentPlan
from app.services.semantic_graph import graph_context
from app.services.teaching import TeachingService
from app.services.teaching_quality import TeachingValidationError, validate_teaching
from tests.test_semantic_graph import example

QUESTION = "Why cannot a dequeued BFS node be processed again?"
ANSWER = (
    "Mark each node when it enters the queue. "
    "A visited check prevents processing it twice and avoids cycles."
)
OLD = "Let us follow the original BFS lesson."


def test_text_only_batch_does_not_prepend_a_previous_visual_purpose():
    candidate = {"narration": ANSWER, "operations": [], "teaching": {"visualPurpose": OLD}}
    compiled = json.loads(compile_visual_batch(json.dumps(candidate), contextual_doubt=True))
    assert compiled["narration"] == ANSWER


def test_bfs_doubts_complete_once_allow_distinct_segments_and_resume(monkeypatch, caplog, tmp_path):
    from app.services import teaching_diagnostics

    monkeypatch.setattr(teaching_diagnostics, "REPO_ROOT", tmp_path)
    calls = []

    def authored_http(request, timeout):
        payload = json.loads(request.data)
        context, _ = json.JSONDecoder().raw_decode(
            payload["messages"][1]["content"].split("Teaching context JSON:\n")[1]
        )
        schema = payload["response_format"]["json_schema"]["schema"]
        calls.append((context, schema, payload["messages"][0]["content"]))
        semantic = context["summary"].get("semanticGraph")
        is_doubt = context["summary"].get("interruptedLesson") and not context["summary"].get(
            "resumingLesson"
        )
        raw = {
            "narration": ANSWER,
            "visualActions": [],
            "teaching": None,
            "check": None,
            "continuation": "complete",
        }
        if not is_doubt:
            raw.update(
                graph=None if semantic else example("breadth_first"),
                narration="Follow this calculated frame.",
                teaching={"conceptId": "bfs", "prerequisiteConceptIds": [], "visualPurpose": OLD},
                continuation="continue",
            )
        elif "graph" in schema["properties"]:
            # Model follows the old strict schema: it cannot finish the doubt yet.
            raw.update(
                graph=None,
                teaching={"conceptId": "bfs", "prerequisiteConceptIds": [], "visualPurpose": OLD},
                continuation="continue",
            )
        elif context["question"] == "Explain the visited check in two short parts.":
            raw.update(
                narration="Mark the node when enqueueing it."
                if context["segmentIndex"] == 0
                else "Skip neighbors already marked, so cycles cannot keep refilling the queue.",
                continuation="continue" if context["segmentIndex"] == 0 else "complete",
            )
        elif context["question"] == "Give a complete explanation.":
            raw["narration"] = (
                ANSWER if len(payload["messages"]) > 2 else "A visited check prevents"
            )
        truncated = context["question"] == "Return a truncated response."
        return BytesIO(
            json.dumps(
                {
                    "choices": [
                        {
                            "finish_reason": "length" if truncated else "stop",
                            "message": {
                                "content": '{"narration":' if truncated else json.dumps(raw)
                            },
                        }
                    ],
                    "usage": {"completion_tokens": 120},
                }
            ).encode()
        )

    monkeypatch.setattr("app.providers.openrouter.urlopen", authored_http)

    async def run():
        settings = Settings(
            _env_file=None,
            app_mode="live",
            openrouter_api_key="authored-test-key",
            teaching_diagnostics=True,
        )
        service = TeachingService(settings, OpenRouterPlanner(settings))
        try:
            session = await service.create(CreateSession(requestId=str(uuid4()), language="en"))
            s = service.get(session["id"])

            async def ready():
                await asyncio.gather(*list(service.tasks), return_exceptions=True)
                t = s.turns[s.active]
                assert not t["error"], t["error"]
                return t

            async def deliver(t, index):
                body = Delivery(
                    requestId=str(uuid4()),
                    baseRevision=s.board["revision"],
                    turnId=t["id"],
                    epoch=t["epoch"],
                    segmentIndex=index,
                )
                first = await service.deliver(s.id, body)
                assert await service.deliver(s.id, body) == first

            original = await service.question(
                s.id, Question(requestId=str(uuid4()), baseRevision=0, question="Explain BFS")
            )
            original_turn = await ready()
            await deliver(original_turn, 0)
            await service.interrupt(
                s.id,
                Interrupt(
                    requestId=str(uuid4()),
                    baseRevision=s.board["revision"],
                    turnId=original["turnId"],
                    epoch=s.epoch,
                ),
            )
            board = deepcopy(s.board)
            graph = deepcopy(graph_context(s.board, s.visual_keys[s.lesson["lessonId"]]))
            request = Question(
                requestId=str(uuid4()),
                baseRevision=s.board["revision"],
                question=QUESTION,
                intent="question",
            )
            accepted = await service.question(s.id, request)
            assert await service.question(s.id, request) == accepted
            doubt = await ready()
            assert len(doubt["segments"]) == 1
            assert doubt["segments"][0]["isFinal"]
            assert doubt["segments"][0]["narration"] == ANSWER
            assert doubt["segments"][0]["operations"] == []
            await deliver(doubt, 0)
            assert s.active is None
            assert s.board == board
            assert sum(c[0]["studentMessageId"] == doubt["student"] for c in calls) == 1
            doubt_request = next(c for c in calls if c[0]["studentMessageId"] == doubt["student"])
            assert "graph" not in doubt_request[1]["properties"]
            assert doubt_request[0]["board"]["objects"]
            assert "Answer the current question directly" in doubt_request[2]
            assert graph_context(s.board, s.visual_keys[s.lesson["lessonId"]]) == graph
            await service.question(
                s.id,
                Question(
                    requestId=str(uuid4()),
                    baseRevision=s.board["revision"],
                    question="Explain the visited check in two short parts.",
                    intent="question",
                ),
            )
            second = await ready()
            await deliver(second, 0)
            await ready()
            await deliver(second, 1)
            assert s.active is None and len(second["segments"]) == 2
            heard = [
                m["text"]
                for m in s.messages
                if m["turnId"] == second["id"] and m["role"] == "tutor"
            ]
            assert len(heard) == len(set(heard)) == 2
            assert s.board == board
            await service.question(
                s.id,
                Question(
                    requestId=str(uuid4()),
                    baseRevision=s.board["revision"],
                    question="Give a complete explanation.",
                    intent="question",
                ),
            )
            repaired = await ready()
            assert repaired["segments"][0]["narration"] == ANSWER
            assert len([c for c in calls if c[0]["studentMessageId"] == repaired["student"]]) == 2
            await deliver(repaired, 0)
            assert s.board == board
            rejected = await service.question(
                s.id,
                Question(
                    requestId=str(uuid4()),
                    baseRevision=s.board["revision"],
                    question="Return a truncated response.",
                    intent="question",
                ),
            )
            await asyncio.gather(*list(service.tasks), return_exceptions=True)
            rejected_turn = s.turns[rejected["turnId"]]
            assert rejected_turn["status"] == "failed" and rejected_turn["segments"] == []
            assert "finish_reason=length" in rejected_turn["error"]["message"]
            assert sum(c[0]["studentMessageId"] == rejected_turn["student"] for c in calls) == 1
            assert not any(
                m["role"] == "tutor" and m["turnId"] == rejected_turn["id"] for m in s.messages
            )
            assert s.board == board
            resumed = await service.resume(
                s.id,
                Resume(requestId=str(uuid4()), baseRevision=s.board["revision"], epoch=s.epoch),
            )
            resumed_turn = await ready()
            assert resumed_turn["id"] == resumed["turn"]["turnId"]
            assert resumed_turn["id"] not in {doubt["id"], second["id"]}
            assert resumed_turn["segments"][0]["operations"]
            assert {o["id"]: o["data"] for o in s.board["objects"]} == {
                o["id"]: o["data"] for o in board["objects"]
            }
        finally:
            await service.close()

    asyncio.run(run())
    traces = [
        json.loads(record.getMessage().split("teaching_trace ", 1)[1])
        for record in caplog.records
        if record.getMessage().startswith("teaching_trace ")
    ]
    assert any(row["event"] == "question_replayed" for row in traces)
    assert any(
        row["event"] == "llm_response"
        and row["finish_reason"] == "stop"
        and row["provider_request_id"]
        for row in traces
    )
    assert any(
        row["event"] == "llm_response" and row["finish_reason"] == "length" for row in traces
    )
    assert any(
        row["event"] == "segment_delivered" and row["segment_id"] and row["request_id"]
        for row in traces
    )
    assert QUESTION not in caplog.text and ANSWER not in caplog.text
    assert "authored-test-key" not in caplog.text


def test_exact_repeated_doubt_segment_is_repaired_but_distinct_segments_are_allowed():
    context = {
        "turnId": "doubt",
        "summary": {
            "interruptedLesson": {"turnId": "original"},
            "prospectivePlayback": {"narration": ANSWER},
        },
    }
    with pytest.raises(TeachingValidationError, match="repeated_doubt_segment"):
        validate_teaching(SegmentPlan(narration=ANSWER, operations=[], isFinal=True), context)
    validate_teaching(
        SegmentPlan(
            narration="Marking on enqueue avoids duplicate queue entries.",
            operations=[],
            isFinal=True,
        ),
        context,
    )


def test_trace_logging_is_disabled_by_default(caplog):
    from app.services.teaching_diagnostics import trace_event

    with caplog.at_level(logging.WARNING):
        trace_event(Settings(_env_file=None), "question_accepted", request_id="authored")
    assert "teaching_trace" not in caplog.text


def test_interrupted_focus_survives_doubt_delivery_prefetch_and_repair():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="fixture"))
        try:
            session = await service.create(CreateSession(requestId=str(uuid4()), language="en"))
            s = service.get(session["id"])
            original = await service.question(
                s.id,
                Question(requestId=str(uuid4()), baseRevision=0, question="Explain binary search"),
            )
            await asyncio.gather(*list(service.tasks))
            t = s.turns[original["turnId"]]
            await service.deliver(
                s.id,
                Delivery(
                    requestId=str(uuid4()),
                    baseRevision=s.board["revision"],
                    turnId=t["id"],
                    epoch=t["epoch"],
                    segmentIndex=0,
                ),
            )
            await asyncio.gather(*list(service.tasks))
            await service.interrupt(
                s.id,
                Interrupt(
                    requestId=str(uuid4()),
                    baseRevision=s.board["revision"],
                    turnId=t["id"],
                    epoch=s.epoch,
                ),
            )
            preserved = deepcopy(s.board)
            pending = s.resume_context["pendingPlan"]
            assert pending["teaching"]["conceptId"] == "midpoint_comparison"
            doubt = await service.question(
                s.id,
                Question(
                    requestId=str(uuid4()),
                    baseRevision=s.board["revision"],
                    question="Why compare the midpoint?",
                    intent="question",
                ),
            )
            answer = s.turns[doubt["turnId"]]
            # A completed clarification establishes coverage, not original-lesson advancement.
            clarification = {
                **deepcopy(pending),
                "segmentId": str(uuid4()),
                "turnId": answer["id"],
                "index": 0,
                "operations": [],
                "cues": [],
            }
            answer["segments"], answer["ack"] = [clarification], 0
            for prospective in (None, clarification):
                answer["_prospective"] = prospective
                context = service.context(s, answer)
                assert context["teachingFocus"]["conceptId"] == "midpoint_comparison"
                assert context["teachingFocus"]["prerequisiteConceptIds"] == ["sorted_order"]
                narration = "The midpoint divides the sorted range."

                def plan(concept, narration=narration):
                    return SegmentPlan(
                        narration=narration,
                        operations=[],
                        isFinal=True,
                        teaching={
                            "conceptId": concept,
                            "prerequisiteConceptIds": ["sorted_order"],
                            "visualPurpose": narration,
                        },
                    )

                with pytest.raises(TeachingValidationError, match="prerequisite_order"):
                    validate_teaching(plan("halving_and_target"), context)
                # Repair keeps the preserved focus without relaxing prerequisites.
                validate_teaching(plan("midpoint_comparison"), context)
            assert t["ack"] == 0 and s.board == preserved
        finally:
            await service.close()

    asyncio.run(run())
