"""One-ahead preparation never commits unseen board/history or learner evidence."""

import asyncio
import json
import threading
from copy import deepcopy
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.board.reducer import execute_commands
from app.config import REPO_ROOT, Settings
from app.main import create_app
from app.providers.openrouter import OpenRouterPlanner
from app.providers.teaching import ProviderFailure, fixture_plan
from app.schemas.teaching import CreateSession, Delivery, LessonUpdate, Prefetch, Question, TurnView
from app.services.teaching import SessionError, TeachingService
from app.services.teaching_quality import annotate_fixture


def key():
    return str(uuid4())


async def first(service):
    view = await service.create(CreateSession(requestId=key(), language="en"))
    record = service.get(view["id"])
    response = await service.question(
        record.id,
        Question(requestId=key(), baseRevision=0, question="Explain binary tree"),
    )
    await asyncio.gather(*list(service.tasks))
    return record, record.turns[response["turnId"]]


def delivery(record, turn, index):
    return Delivery(
        requestId=key(),
        baseRevision=record.board["revision"],
        turnId=turn["id"],
        epoch=turn["epoch"],
        segmentIndex=index,
    )


def test_prefetch_is_one_ahead_idempotent_and_keeps_canonical_state_unmodified():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="fixture"))
        try:
            record, turn = await first(service)
            before = deepcopy(service.view(record))
            request = Prefetch(epoch=turn["epoch"], segmentIndex=0)
            await asyncio.gather(
                *[service.prefetch(record.id, turn["id"], request) for _ in range(3)]
            )
            await asyncio.gather(*list(service.tasks))
            assert len(turn["segments"]) == 2
            assert service.view(record) == before
            assert turn["ack"] == -1
            assert service.jobs == 0
            await service.prefetch(record.id, turn["id"], request)
            assert len(turn["segments"]) == 2 and not service.tasks
            current = turn["segments"][0]
            expected = execute_commands(record.board, current["operations"])
            await service.deliver(record.id, delivery(record, turn, 0))
            assert record.board["objects"] == expected["objects"]
            assert turn["ack"] == 0 and len(turn["segments"]) == 2
            assert not service.tasks  # No third segment without explicit playback prefetch.
            assert len(record.messages) == 2
        finally:
            await service.close()

    asyncio.run(run())


def test_prefetch_uses_explicit_prospective_state_without_fabricating_delivery():
    class Planner:
        contexts = []

        def next(self, context, validate):
            self.contexts.append(deepcopy(context))
            return validate(annotate_fixture(fixture_plan(context), context))

    async def run():
        planner = Planner()
        service = TeachingService(Settings(_env_file=None, app_mode="live"), planner)
        try:
            record, turn = await first(service)
            await service.prefetch(
                record.id, turn["id"], Prefetch(epoch=turn["epoch"], segmentIndex=0)
            )
            await asyncio.gather(*list(service.tasks))
            assert turn["status"] != "failed", turn["error"]
            context = planner.contexts[1]
            assert context["completedSegments"] == []
            assert context["introducedConceptIds"] == []
            assert context["concepts"] == []
            assert len(context["messages"]) == 1
            assert (
                context["summary"]["prospectivePlayback"]["segmentId"]
                == turn["segments"][0]["segmentId"]
            )
            assert context["summary"]["prospectiveConceptIds"]
            assert context["board"]["objects"] and record.board["objects"] == []
            assert len(turn["segments"]) == 2
        finally:
            await service.close()

    asyncio.run(run())


def test_prefetched_openrouter_actions_reuse_uncommitted_bindings_without_publishing_them():
    contexts = []

    def transport(payload):
        context, _ = json.JSONDecoder().raw_decode(
            payload["messages"][1]["content"].split("Teaching context JSON:\n")[1]
        )
        contexts.append(context)
        following = context["segmentIndex"] > 0
        purpose = (
            "This root has zero children, so highlighting it makes the leaf case visible."
            if following
            else "A node can have at most two children, so this root makes the rule visible."
        )
        return json.dumps(
            {
                "narration": purpose,
                "visualActions": [{"action": "highlight", "key": "node_root", "active": True}]
                if following
                else [
                    {
                        "action": "ensure_node",
                        "key": "node_root",
                        "label": "Root",
                        "shape": "circle",
                    }
                ],
                "teaching": {
                    "conceptId": "leaf_case" if following else "child_limit",
                    "prerequisiteConceptIds": ["child_limit"] if following else [],
                    "visualPurpose": purpose,
                },
                "continuation": "complete" if following else "continue",
                "check": None,
            }
        )

    async def run():
        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="test")
        service = TeachingService(settings, OpenRouterPlanner(settings, transport))
        try:
            record, turn = await first(service)
            assert turn["status"] != "failed", turn["error"]
            before = deepcopy(service.view(record))
            await service.prefetch(
                record.id, turn["id"], Prefetch(epoch=turn["epoch"], segmentIndex=0)
            )
            await asyncio.gather(*list(service.tasks))
            assert turn["status"] == "complete", turn["error"]
            assert len(contexts) == 2
            assert contexts[1]["summary"]["visualCatalog"]
            assert contexts[1]["introducedConceptIds"] == []
            assert record.visual_keys == {} and service.view(record) == before
            ids = {obj["id"] for obj in turn["projected"]["objects"]}
            assert all(op["objectId"] in ids for op in turn["segments"][1]["operations"])
            await service.deliver(record.id, delivery(record, turn, 0))
            assert record.visual_keys
            await service.deliver(record.id, delivery(record, turn, 1))
            assert {obj["id"] for obj in record.board["objects"]} == ids
            assert any(obj["highlighted"] for obj in record.board["objects"])
        finally:
            await service.close()

    asyncio.run(run())


def test_prefetch_failure_is_deferred_until_valid_current_segment_delivers():
    class Planner:
        def next(self, context, validate):
            if context["segmentIndex"]:
                raise ProviderFailure("Teaching provider failed.", code="provider_failed")
            return validate(annotate_fixture(fixture_plan(context), context))

    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            record, turn = await first(service)
            await service.prefetch(
                record.id, turn["id"], Prefetch(epoch=turn["epoch"], segmentIndex=0)
            )
            await asyncio.gather(*list(service.tasks))
            assert turn["status"] != "failed" and record.active == turn["id"]
            result = await service.deliver(record.id, delivery(record, turn, 0))
            assert result["board"]["objects"]
            assert turn["ack"] == 0 and turn["status"] == "failed"
            assert record.active is None
            assert turn["timings"][-1]["outcome"] == "failed"
        finally:
            await service.close()

    asyncio.run(run())


def test_cancel_keeps_worker_capacity_until_noninterruptible_request_returns():
    entered, release = threading.Event(), threading.Event()

    class Planner:
        def next(self, context, validate):
            if context["segmentIndex"]:
                entered.set()
                release.wait(5)
            return validate(annotate_fixture(fixture_plan(context), context))

    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            record, turn = await first(service)
            request = Prefetch(epoch=turn["epoch"], segmentIndex=0)
            await service.prefetch(record.id, turn["id"], request)
            for _ in range(100):
                if entered.is_set():
                    break
                await asyncio.sleep(0.005)
            assert entered.is_set()
            await service.cancel_prefetch(record.id, turn["id"], request)
            await asyncio.sleep(0.01)
            assert service.jobs == 1
            assert service.turn_view(record, turn["id"])["preparingIndex"] is None
            release.set()
            for _ in range(100):
                if service.jobs == 0:
                    break
                await asyncio.sleep(0.005)
            assert service.jobs == 0 and len(turn["segments"]) == 1
        finally:
            release.set()
            await service.close()

    asyncio.run(run())


def test_prefetch_rejects_stale_scope_and_cannot_look_two_segments_ahead():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="fixture"))
        try:
            record, turn = await first(service)
            for request in [
                Prefetch(epoch=turn["epoch"] + 1, segmentIndex=0),
                Prefetch(epoch=turn["epoch"], segmentIndex=1),
            ]:
                with pytest.raises(SessionError) as error:
                    await service.prefetch(record.id, turn["id"], request)
                assert error.value.status == 409
            assert len(turn["segments"]) == 1
        finally:
            await service.close()

    asyncio.run(run())


def test_cancel_after_acknowledgement_can_resume_explicitly_without_replaying_history():
    entered, release = threading.Event(), threading.Event()

    class Planner:
        calls = 0

        def next(self, context, validate):
            if context["segmentIndex"]:
                self.calls += 1
                if self.calls == 1:
                    entered.set()
                    release.wait(5)
            return validate(annotate_fixture(fixture_plan(context), context))

    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            record, turn = await first(service)
            body = Prefetch(epoch=turn["epoch"], segmentIndex=0)
            await service.prefetch(record.id, turn["id"], body)
            for _ in range(100):
                if entered.is_set():
                    break
                await asyncio.sleep(0.005)
            assert entered.is_set()
            await service.deliver(record.id, delivery(record, turn, 0))
            assert service.jobs == 1  # Delivery never starts a duplicate planner.
            await service.cancel_prefetch(record.id, turn["id"], body)
            await asyncio.sleep(0.005)
            release.set()
            for _ in range(100):
                if service.jobs == 0:
                    break
                await asyncio.sleep(0.005)
            assert len(turn["segments"]) == 1 and turn["ack"] == 0
            await service.prefetch(record.id, turn["id"], body)
            await asyncio.gather(*list(service.tasks))
            assert len(turn["segments"]) == 2
            assert turn["ack"] == 0 and len(record.messages) == 2
            assert service.jobs == 0
        finally:
            release.set()
            await service.close()

    asyncio.run(run())


def test_bundle_routes_and_request_timing_headers_are_additive():
    with TestClient(create_app(Settings(_env_file=None, app_mode="fixture"))) as client:
        session = client.post("/api/v1/sessions", json={"requestId": key()}).json()
        result = client.post(
            f"/api/v1/sessions/{session['id']}/lesson-turns",
            json={
                "requestId": key(),
                "baseRevision": 0,
                "question": "Explain binary tree",
            },
        )
        assert result.status_code == 202
        bundle = result.json()
        assert bundle["session"]["activeTurnId"] == bundle["turn"]["turnId"]
        assert "timings" in bundle["turn"] and "preparingIndex" in bundle["turn"]
        response = client.post("/api/voice/synthesize", json={"narration": "Hello."})
        assert response.status_code == 503
        assert "tts;dur=" in response.headers["server-timing"]


def test_cancel_before_task_starts_releases_capacity_and_delivery_can_continue():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="fixture"))
        try:
            record, turn = await first(service)
            body = Prefetch(epoch=turn["epoch"], segmentIndex=0)
            await service.prefetch(record.id, turn["id"], body)
            await service.cancel_prefetch(record.id, turn["id"], body)
            # No yield between scheduling/cancellation/delivery: the cancelled
            # generate coroutine never enters its body/finally block.
            await service.deliver(record.id, delivery(record, turn, 0))
            await asyncio.gather(*list(service.tasks), return_exceptions=True)
            assert service.jobs == 0
            assert len(turn["segments"]) == 2 and turn["ack"] == 0
            assert len(record.messages) == 2
        finally:
            await service.close()

    asyncio.run(run())


def test_prefetch_failure_after_acknowledgement_preserves_delivered_state():
    entered, release = threading.Event(), threading.Event()

    class Planner:
        def next(self, context, validate):
            if context["segmentIndex"]:
                entered.set()
                release.wait(5)
                raise ProviderFailure("Teaching provider failed.", code="provider_failed")
            return validate(annotate_fixture(fixture_plan(context), context))

    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="live"), Planner())
        try:
            record, turn = await first(service)
            await service.prefetch(
                record.id, turn["id"], Prefetch(epoch=turn["epoch"], segmentIndex=0)
            )
            for _ in range(100):
                if entered.is_set():
                    break
                await asyncio.sleep(0.005)
            await service.deliver(record.id, delivery(record, turn, 0))
            board, messages = deepcopy(record.board), deepcopy(record.messages)
            release.set()
            await asyncio.gather(*list(service.tasks))
            assert turn["status"] == "failed" and record.active is None
            assert record.board == board and record.messages == messages
            assert service.jobs == 0
        finally:
            release.set()
            await service.close()

    asyncio.run(run())


def test_replayed_bundles_cannot_mix_current_session_with_an_old_turn():
    async def run():
        service = TeachingService(Settings(_env_file=None, app_mode="fixture"))
        try:
            session = await service.create(CreateSession(requestId=key(), language="en"))
            record = service.get(session["id"])
            question = Question(requestId=key(), baseRevision=0, question="Explain binary tree")
            bundle = await service.question_bundle(record.id, question)
            turn = record.turns[bundle["turn"]["turnId"]]
            await asyncio.gather(*list(service.tasks))
            first_delivery = None
            while record.active:
                index = turn["ack"] + 1
                request = delivery(record, turn, index)
                if first_delivery is None:
                    first_delivery = request
                await service.delivery_bundle(record.id, request)
                await asyncio.gather(*list(service.tasks))
            await service.question(
                record.id,
                Question(
                    requestId=key(),
                    baseRevision=record.board["revision"],
                    question="Explain Pythagoras",
                ),
            )
            for action, request in [
                (service.question_bundle, question),
                (service.delivery_bundle, first_delivery),
            ]:
                with pytest.raises(SessionError) as error:
                    await action(record.id, request)
                assert error.value.status == 409
        finally:
            await service.close()

    asyncio.run(run())


def test_shared_pipeline_contracts():
    fixture = json.loads((REPO_ROOT / "fixtures/pipeline.json").read_text(encoding="utf8"))
    for name, model in [("prefetch", Prefetch), ("turn", TurnView), ("lessonUpdate", LessonUpdate)]:
        for payload in fixture[name]["valid"]:
            model.model_validate(payload)
        for payload in fixture[name]["invalid"]:
            with pytest.raises(ValidationError):
                model.model_validate(payload)
