"""Authored clocks/metadata prove M5 reconciliation; no provider requests or recordings."""

import asyncio
import json
import threading
from copy import deepcopy
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.board.reducer import empty_board
from app.config import REPO_ROOT, Settings
from app.main import create_app
from app.schemas.board import BoardDocument
from app.schemas.speech import CharacterAlignment, SynthesisRequest, SynthesizedSpeech
from app.schemas.teaching import CreateSession, Delivery, Interrupt, Question, Resume, SegmentPlan
from app.services.teaching import SessionError, TeachingService
from app.services.timeline import generate_timeline
from app.services.visual_compiler import VisualBinding


def uid():
    return str(uuid4())


class Planner:
    def next(self, context, validate):
        operations = [
            {
                "type": "draw_circle",
                "commandId": "a",
                "id": "a",
                "semantic": {"label": "A", "role": "node"},
                "data": {"kind": "circle", "x": 300, "y": 300, "radius": 60},
            },
            {
                "type": "write_text",
                "commandId": "label",
                "id": "label",
                "semantic": {"label": "A label", "role": "label"},
                "data": {
                    "kind": "text",
                    "x": 280,
                    "y": 280,
                    "width": 40,
                    "height": 35,
                    "fontSize": 20,
                    "text": "A",
                },
            },
            {
                "type": "draw_circle",
                "commandId": "b",
                "id": "b",
                "semantic": {"label": "B", "role": "node"},
                "data": {"kind": "circle", "x": 600, "y": 300, "radius": 60},
            },
        ]
        if context["board"]["objects"]:
            operations = [
                {
                    "type": "highlight_object",
                    "commandId": "reuse",
                    "objectId": context["board"]["objects"][0]["id"],
                    "active": True,
                }
            ]
        cues = [
            {"cueId": f"cue{i}", "phrase": phrase, "operationIndices": [i]}
            for i, phrase in enumerate(["One", "Two", "Three"][: len(operations)])
        ]
        return validate(
            SegmentPlan(
                narration="One. Two. Three.",
                operations=operations,
                cues=cues,
                teaching={
                    "conceptId": context["teachingFocus"]["conceptId"],
                    "prerequisiteConceptIds": context["teachingFocus"]["prerequisiteConceptIds"],
                    "visualPurpose": "One",
                },
                isFinal=True,
                check="Which node is present?",
            )
        )


async def ready(service, session, response):
    turn = session.turns[response["turnId"]]
    for _ in range(100):
        if turn["segments"] or turn["status"] == "failed":
            break
        await asyncio.sleep(0.005)
    assert turn["status"] != "failed", turn["error"]
    assert turn["segments"]
    return turn


async def start(service):
    view = await service.create(CreateSession(requestId=uid(), language="en"))
    session = service.get(view["id"])
    question = Question(
        requestId=uid(),
        baseRevision=0,
        question="Explain TCP congestion control",
        intent="question",
    )
    response = await service.question(session.id, question)
    return session, await ready(service, session, response), question


async def register(service, session, turn):
    segment = turn["segments"][turn["ack"] + 1]
    plan = SegmentPlan.model_validate(
        {
            key: value
            for key, value in segment.items()
            if key not in {"segmentId", "index", "lessonId", "turnId"}
        }
    )
    alignment = CharacterAlignment(
        characters=list(plan.narration),
        character_start_times_seconds=[i / 10 for i in range(len(plan.narration))],
        character_end_times_seconds=[(i + 1) / 10 for i in range(len(plan.narration))],
    )
    body = SynthesisRequest(
        narration=plan.narration,
        segment=plan,
        board=BoardDocument.model_validate(session.board),
        playbackScope={
            "sessionId": session.id,
            "turnId": turn["id"],
            "epoch": turn["epoch"],
            "segmentIndex": segment["index"],
        },
    )
    await service.validate_playback(body)
    speech = SynthesizedSpeech(
        protocolVersion="synthesis.v1",
        mimeType="audio/mpeg",
        provider="elevenlabs",
        audio_base64="SUQzAAAA",
        alignment=alignment,
        normalized_alignment=None,
        timeline=generate_timeline(plan, alignment, body.board),
    )
    return body, await service.register_playback(body, speech)


def interrupt_request(session, turn, speech=None, offset=0.6, count=2, **extra):
    return Interrupt(
        requestId=uid(),
        baseRevision=session.board["revision"],
        turnId=turn["id"],
        epoch=turn["epoch"],
        cursor={
            "segmentIndex": turn["ack"] + 1,
            "playbackId": speech.playbackId,
            "audioPositionSeconds": offset,
            "appliedOperationCount": count,
        }
        if speech
        else None,
        **extra,
    )


def test_interrupt_commits_only_applied_prefix_preserves_ids_bindings_and_heard_history():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            session, turn, _ = await start(service)
            _, speech = await register(service, session, turn)
            ops = turn["segments"][0]["operations"]
            turn["visualBindings"] = {
                turn["segments"][0]["segmentId"]: {
                    "a": VisualBinding("node", (ops[0]["id"], ops[1]["id"]), "circle"),
                    "b": VisualBinding("node", (ops[2]["id"], "future-label"), "circle"),
                }
            }
            request = interrupt_request(session, turn, speech)
            result = await service.interrupt(session.id, request)
            assert [obj["id"] for obj in result["board"]["objects"]] == [ops[0]["id"], ops[1]["id"]]
            assert result["boardRevision"] == 2 and result["epoch"] == turn["epoch"] + 1
            assert result["state"] == "INTERRUPTED" and result["resumeAvailable"]
            assert result["activeTurnId"] is None and turn["status"] == "interrupted"
            assert session.learner_revision == 0 and session.pending_check is None
            assert list(session.visual_keys[turn["lesson"]["lessonId"]]) == ["a"]
            assert session.messages[-1]["text"] == "One. T"
            assert session.messages[-1]["interrupted"] and session.messages[-1]["check"] is None
            assert await service.interrupt(session.id, request) == result
            assert session.board["revision"] == 2
            assert service.context(session, turn)["completedSegments"] == []
            assert service.context(session, turn)["introducedConceptIds"] == []
            with pytest.raises(SessionError, match="inactive turn"):
                await service.deliver(
                    session.id,
                    Delivery(
                        requestId=uid(),
                        baseRevision=2,
                        turnId=turn["id"],
                        epoch=turn["epoch"],
                        segmentIndex=0,
                    ),
                )
        finally:
            await service.close()

    asyncio.run(run())


@pytest.mark.parametrize("mutation", ["count", "token", "offset"])
def test_invalid_cursor_cannot_mutate_board_or_epoch(mutation):
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            session, turn, _ = await start(service)
            _, speech = await register(service, session, turn)
            request = interrupt_request(session, turn, speech)
            if mutation == "count":
                request.cursor.appliedOperationCount = 3
            elif mutation == "token":
                request.cursor.playbackId = "unknown"
            else:
                request.cursor.audioPositionSeconds = 0
            before = deepcopy(service.view(session))
            with pytest.raises(SessionError):
                await service.interrupt(session.id, request)
            assert service.view(session) == before
        finally:
            await service.close()

    asyncio.run(run())


def test_interruption_cancels_llm_and_late_worker_does_not_publish_or_release_admission_early():
    entered, released = threading.Event(), threading.Event()

    class Slow(Planner):
        def next(self, context, validate):
            entered.set()
            released.wait(2)
            return super().next(context, validate)

    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Slow())
        try:
            view = await service.create(CreateSession(requestId=uid(), language="en"))
            session = service.get(view["id"])
            response = await service.question(
                session.id, Question(requestId=uid(), baseRevision=0, question="Explain TCP")
            )
            turn = session.turns[response["turnId"]]
            await asyncio.to_thread(entered.wait, 1)
            await service.interrupt(session.id, interrupt_request(session, turn))
            await asyncio.sleep(0.01)
            assert service.jobs == 1 and session.board == empty_board()
            released.set()
            await asyncio.gather(*service.workers)
            await asyncio.sleep(0.01)
            assert service.jobs == 0 and turn["segments"] == []
            assert session.state == "INTERRUPTED"
        finally:
            released.set()
            await service.close()

    asyncio.run(run())


def test_pending_question_races_are_bound_to_exact_request_identity():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="fixture"))
        try:
            view = await service.create(CreateSession(requestId=uid()))
            session = service.get(view["id"])
            question = Question(
                requestId=uid(), baseRevision=0, question="Explain TCP", intent="question"
            )
            await service.interrupt(
                session.id,
                Interrupt(
                    requestId=uid(),
                    baseRevision=0,
                    turnId=None,
                    epoch=0,
                    pendingRequestId=question.requestId,
                    listening=True,
                ),
            )
            assert session.state == "LISTENING"
            with pytest.raises(SessionError, match="interrupted"):
                await service.question(session.id, question)
            assert not session.messages
            question = Question(
                requestId=uid(), baseRevision=0, question="Explain TCP", intent="question"
            )
            before = session.epoch
            response = await service.question(session.id, question)
            await service.interrupt(
                session.id,
                Interrupt(
                    requestId=uid(),
                    baseRevision=0,
                    turnId=None,
                    epoch=before,
                    pendingRequestId=question.requestId,
                ),
            )
            assert session.turns[response["turnId"]]["status"] == "interrupted"
        finally:
            await service.close()

    asyncio.run(run())


def test_acknowledgement_race_preserves_committed_whole_step_without_reapplying_it():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            session, turn, _ = await start(service)
            _, speech = await register(service, session, turn)
            request = interrupt_request(session, turn, speech, offset=2, count=3)
            # Keep a nonfinal active turn to represent ended/acknowledgement racing the microphone.
            turn["segments"][0]["isFinal"] = False
            turn["segments"][0]["continuation"] = "continue"
            await service.deliver(
                session.id,
                Delivery(
                    requestId=uid(),
                    baseRevision=0,
                    turnId=turn["id"],
                    epoch=turn["epoch"],
                    segmentIndex=0,
                ),
            )
            result = await service.interrupt(session.id, request)
            assert result["boardRevision"] == 3
            assert len(result["messages"]) == 2 and not result["messages"][-1].get(
                "interrupted", False
            )
        finally:
            await service.close()

    asyncio.run(run())


def test_tcp_focused_answer_and_nested_interruption_resume_original_lesson_with_new_turn():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="fixture"))
        try:
            session, original, _ = await start(service)
            _, speech = await register(service, session, original)
            count = len(original["segments"][0]["operations"])
            await service.interrupt(
                session.id, interrupt_request(session, original, speech, offset=1, count=count)
            )
            ids = {obj["id"] for obj in session.board["objects"]}
            answer = await service.question(
                session.id,
                Question(
                    requestId=uid(),
                    baseRevision=session.board["revision"],
                    question="Why does the congestion window double every RTT?",
                    intent="question",
                ),
            )
            doubt = await ready(service, session, answer)
            assert "each ACK adds one MSS" in doubt["segments"][0]["narration"]
            await service.interrupt(session.id, interrupt_request(session, doubt))
            assert session.resume_context["question"] == "Explain TCP congestion control"
            resumed = await service.resume(
                session.id,
                Resume(
                    requestId=uid(), baseRevision=session.board["revision"], epoch=session.epoch
                ),
            )
            assert resumed["turn"]["turnId"] not in {original["id"], doubt["id"]}
            resumed_turn = await ready(service, session, resumed["turn"])
            assert resumed_turn["lesson"]["lessonId"] == original["lesson"]["lessonId"]
            assert {obj["id"] for obj in session.board["objects"]} == ids
            assert all(
                op.get("objectId") in ids for op in resumed_turn["segments"][0]["operations"]
            )
        finally:
            await service.close()

    asyncio.run(run())


def test_scoped_synthesis_rejects_altered_plan_and_stale_tts_registration():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            session, turn, _ = await start(service)
            body, speech = await register(service, session, turn)
            invalid = body.model_copy(deep=True)
            invalid.segment.operations[0].id = "forged"
            with pytest.raises(SessionError, match="differs"):
                await service.validate_playback(invalid)
            await service.interrupt(session.id, interrupt_request(session, turn))
            with pytest.raises(SessionError, match="inactive"):
                await service.register_playback(body, speech)
            assert session.board == empty_board()
        finally:
            await service.close()

    asyncio.run(run())


def test_api_interrupt_cancels_owned_async_tts_request():
    settings = Settings(
        _env_file=None, app_mode="fixture", elevenlabs_api_key="fake", elevenlabs_voice_id="voice"
    )
    with TestClient(create_app(settings)) as client:
        service = client.app.state.teaching
        session, turn, _ = client.portal.call(start, service)
        entered, cancelled = threading.Event(), threading.Event()

        async def slow(body):
            entered.set()
            try:
                await asyncio.sleep(10)
            finally:
                cancelled.set()

        client.app.state.tts.synthesize = slow
        segment = turn["segments"][0]
        body = {
            "narration": segment["narration"],
            "segment": {
                key: value
                for key, value in segment.items()
                if key not in {"segmentId", "index", "lessonId", "turnId"}
            },
            "board": session.board,
            "playbackScope": {
                "sessionId": session.id,
                "turnId": turn["id"],
                "epoch": turn["epoch"],
                "segmentIndex": 0,
            },
        }
        result = []
        thread = threading.Thread(
            target=lambda: result.append(client.post("/api/voice/synthesize", json=body))
        )
        thread.start()
        assert entered.wait(2)
        response = client.post(
            f"/api/v1/sessions/{session.id}/interrupt",
            json=interrupt_request(session, turn).model_dump(),
        )
        assert response.status_code == 200
        thread.join(2)
        assert cancelled.is_set() and result[0].status_code == 409


def test_shared_m5_contract_fixtures():
    from app.schemas.teaching import SessionView, TurnView

    data = json.loads((REPO_ROOT / "fixtures/interruptions.json").read_text(encoding="utf-8"))
    for key, model in {
        "interrupt": Interrupt,
        "resume": Resume,
        "session": SessionView,
        "turn": TurnView,
        "synthesisRequest": SynthesisRequest,
        "speech": SynthesizedSpeech,
    }.items():
        for value in data[key]["valid"]:
            model.model_validate(value)
        for value in data[key]["invalid"]:
            with pytest.raises(ValueError):
                model.model_validate(value)


def test_interrupt_before_first_generation_preserves_topic_for_focused_doubt():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="fixture"))
        try:
            view = await service.create(CreateSession(requestId=uid(), language="en"))
            session = service.get(view["id"])
            response = await service.question(
                session.id,
                Question(
                    requestId=uid(),
                    baseRevision=0,
                    question="Explain TCP congestion control",
                    intent="question",
                ),
            )
            original = session.turns[response["turnId"]]
            await service.interrupt(session.id, interrupt_request(session, original))
            assert (
                session.lesson["topic"] == "TCP congestion control"
                and session.board == empty_board()
            )
            answer = await service.question(
                session.id,
                Question(
                    requestId=uid(),
                    baseRevision=0,
                    question="Why does the congestion window double every RTT?",
                    intent="question",
                ),
            )
            doubt = await ready(service, session, answer)
            assert doubt["lesson"]["lessonId"] == original["lesson"]["lessonId"]
            assert "each ACK adds one MSS" in doubt["segments"][0]["narration"]
        finally:
            await service.close()

    asyncio.run(run())


def test_final_delivery_race_can_enter_listening_without_reapplying_or_saving_completed_lesson():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            session, turn, _ = await start(service)
            _, speech = await register(service, session, turn)
            request = interrupt_request(session, turn, speech, offset=2, count=3, listening=True)
            await service.deliver(
                session.id,
                Delivery(
                    requestId=uid(),
                    baseRevision=0,
                    turnId=turn["id"],
                    epoch=turn["epoch"],
                    segmentIndex=0,
                ),
            )
            assert session.active is None
            result = await service.interrupt(session.id, request)
            assert result["state"] == "LISTENING" and result["boardRevision"] == 3
            assert not result["resumeAvailable"] and len(result["messages"]) == 2
        finally:
            await service.close()

    asyncio.run(run())


def test_resume_rejects_a_request_id_owned_by_interruption_without_mutating_state():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            session, turn, _ = await start(service)
            stop = interrupt_request(session, turn)
            await service.interrupt(session.id, stop)
            before = deepcopy(service.view(session))
            with pytest.raises(SessionError) as error:
                await service.resume(
                    session.id,
                    Resume(
                        requestId=stop.requestId,
                        baseRevision=session.board["revision"],
                        epoch=session.epoch,
                    ),
                )
            assert error.value.status == 409
            assert service.view(session) == before
        finally:
            await service.close()

    asyncio.run(run())
