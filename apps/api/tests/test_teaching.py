import asyncio
import json
import time
from copy import deepcopy
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.board.reducer import empty_board, execute_commands
from app.config import REPO_ROOT, Settings
from app.main import create_app
from app.providers.teaching import GeminiPlanner, ProviderFailure, fixture_plan
from app.schemas.teaching import (
    CreateSession,
    Delivery,
    Question,
    SegmentPlan,
    SessionView,
    TurnView,
)
from app.services.references import Clarification, resolve_reference
from app.services.teaching import SessionError, TeachingService


def key():
    return str(uuid4())


@pytest.fixture
def client():
    with TestClient(create_app(Settings(_env_file=None, app_mode="fixture"))) as client:
        yield client


def session(client, language="hinglish"):
    response = client.post("/api/v1/sessions", json={"requestId": key(), "language": language})
    assert response.status_code == 201, response.text
    return response.json()


def ready(client, s, text):
    response = client.post(
        f"/api/v1/sessions/{s['id']}/turns",
        json={
            "requestId": key(),
            "baseRevision": s["boardRevision"],
            "question": text,
        },
    )
    assert response.status_code == 202, response.text
    return poll(client, s, response.json()["turnId"])


def poll(client, s, tid, after=-1):
    for _ in range(100):
        t = client.get(f"/api/v1/sessions/{s['id']}/turns/{tid}?afterSegmentIndex={after}").json()
        if t["segments"] or t["status"] == "failed":
            assert t["status"] != "failed", t
            return t
        time.sleep(0.01)
    pytest.fail("Segment was not published")


def deliver(client, s, t, index):
    response = client.post(
        f"/api/v1/sessions/{s['id']}/text-delivery",
        json={
            "requestId": key(),
            "baseRevision": s["boardRevision"],
            "turnId": t["turnId"],
            "epoch": t["epoch"],
            "segmentIndex": index,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def lesson(client, s, text):
    t = ready(client, s, text)
    index = 0
    while True:
        final = t["segments"][0]["isFinal"]
        s = deliver(client, s, t, index)
        if final:
            return s
        t = poll(client, s, t["turnId"], after=index)
        index += 1


@pytest.mark.parametrize("language", ["en", "hi", "hinglish"])
def test_incremental_projected_delivery_and_identity(client, language):
    s = session(client, language)
    t = ready(client, s, "Explain binary tree")
    assert len(t["segments"]) == 1 and t["hasMore"]
    assert t["segments"][0]["operations"]
    assert client.get(f"/api/v1/sessions/{s['id']}").json()["board"]["objects"] == []
    # Polling does not generate a full lesson or commit projected objects.
    assert len(poll(client, s, t["turnId"])["segments"]) == 1
    s = deliver(client, s, t, 0)
    ids = [o["id"] for o in s["board"]["objects"]]
    assert len(ids) == 9 and all(o["semantic"] for o in s["board"]["objects"])
    t = poll(client, s, t["turnId"], 0)
    assert t["status"] == "complete"
    s = deliver(client, s, t, 1)
    assert s["activeTurnId"] is None
    assert [o["id"] for o in s["board"]["objects"]] == ids
    assert s["concepts"] == []  # Tutor output is never student evidence.
    assert "children" in s["messages"][-1]["text"]


def test_references_and_validated_subtree_preserve_ids(client):
    s = lesson(client, session(client), "Explain binary tree")
    original = deepcopy(s["board"]["objects"])
    s = lesson(client, s, "Explain the left node")
    assert s["board"]["objects"] == original
    s = lesson(client, s, "Remove the right subtree")
    remaining = s["board"]["objects"]
    assert [o["id"] for o in remaining] == [original[i]["id"] for i in [0, 1, 5]]
    assert set(s["board"]["tombstones"]) == {original[i]["id"] for i in [2, 3, 4, 6, 7, 8]}
    s = lesson(client, s, "Explain Pythagoras")
    s = lesson(client, s, "Highlight the second equation")
    equations = [o for o in s["board"]["objects"] if o["data"]["kind"] == "equation"]
    assert not equations[0]["highlighted"] and equations[1]["highlighted"]


def test_misconception_is_evidence_linked_revisable_and_session_local(client):
    s = lesson(client, session(client), "A binary tree always has exactly two children")
    c = s["concepts"][0]
    assert c["misconception"] == "suspected" and c["weakConcept"]
    assert c["evidenceMessageIds"] == [s["messages"][0]["id"]]
    assert "at most" in s["messages"][-1]["text"]
    s = lesson(client, s, "A binary tree has at most two children, so zero or one is allowed")
    assert s["learnerRevision"] == 2
    assert s["concepts"][0]["misconception"] == "dismissed"
    assert s["concepts"][0]["understanding"] == "demonstrated"
    assert len(s["concepts"][0]["evidenceMessageIds"]) == 2
    assert session(client)["concepts"] == []


def test_idempotency_conflicts_preferences_and_turn_scope(client):
    body = {"requestId": key(), "language": "en"}
    a = client.post("/api/v1/sessions", json=body).json()
    assert client.post("/api/v1/sessions", json=body).json() == a
    assert client.post("/api/v1/sessions", json={**body, "language": "hi"}).status_code == 409
    body = {"requestId": key(), "baseRevision": 0, "question": "Explain binary tree"}
    path = f"/api/v1/sessions/{a['id']}"
    t = client.post(path + "/turns", json=body).json()
    assert client.post(path + "/turns", json=body).json() == t
    assert client.post(path + "/turns", json={**body, "question": "changed"}).status_code == 409
    assert client.post(path + "/turns", json={**body, "requestId": key()}).status_code == 409
    b = session(client)
    assert client.get(f"/api/v1/sessions/{b['id']}/turns/{t['turnId']}").status_code == 404
    prefs = {
        "requestId": key(),
        "baseRevision": 0,
        "language": "hi",
        "pace": "slow",
        "captionsEnabled": False,
    }
    assert client.patch(path, json=prefs).status_code == 409
    t = poll(client, a, t["turnId"])
    ack = {
        "requestId": key(),
        "baseRevision": 0,
        "turnId": t["turnId"],
        "epoch": t["epoch"],
        "segmentIndex": 0,
    }
    assert client.post(path + "/text-delivery", json={**ack, "epoch": 0}).status_code == 409
    assert client.post(path + "/text-delivery", json={**ack, "segmentIndex": 1}).status_code == 409
    response = client.post(path + "/text-delivery", json=ack)
    assert response.status_code == 200
    assert client.post(path + "/text-delivery", json=ack).json() == response.json()
    a = response.json()
    t = poll(client, a, t["turnId"], 0)
    a = deliver(client, a, t, 1)
    assert (
        client.patch(path, json={**prefs, "baseRevision": a["boardRevision"]}).json()["pace"]
        == "slow"
    )
    assert client.post(path + "/turns", json={**body, "requestId": key()}).status_code == 409


@pytest.mark.parametrize("question", ["", "  ", "x" * 2001])
def test_bounded_question(client, question):
    s = session(client)
    r = client.post(
        f"/api/v1/sessions/{s['id']}/turns",
        json={"requestId": key(), "baseRevision": 0, "question": question},
    )
    assert r.status_code == 422
    assert question not in r.text or not question.strip()


def test_body_limit_and_unknown_demo_are_honest(client):
    assert client.post("/api/v1/sessions", content="x" * 262145).status_code == 413
    s = lesson(client, session(client), "Explain quantum entanglement")
    assert "arbitrary questions require live mode" in s["messages"][-1]["text"]
    assert s["board"]["objects"] == []


def test_live_missing_configuration_is_failure_without_fixture_fallback():
    with TestClient(
        create_app(
            Settings(
                _env_file=None,
                app_mode="live",
                teaching_provider="gemini",
                gemini_api_key=None,
                gemini_model=None,
            )
        )
    ) as c:
        s = session(c)
        t = c.post(
            f"/api/v1/sessions/{s['id']}/turns",
            json={"requestId": key(), "baseRevision": 0, "question": "Explain binary tree"},
        ).json()
        for _ in range(100):
            result = c.get(f"/api/v1/sessions/{s['id']}/turns/{t['turnId']}").json()
            if result["status"] == "failed":
                break
            time.sleep(0.01)
        assert result["status"] == "failed" and result["segments"] == []
        assert "GEMINI_API_KEY" in result["error"]["message"]


def tree_board():
    plan = fixture_plan({"language": "en", "question": "binary tree", "segmentIndex": 0})
    return execute_commands(
        empty_board(), [o.model_dump(exclude_unset=True) for o in plan.operations]
    )


@pytest.mark.parametrize(
    "case", ["tie", "cycle", "multi_parent", "student", "missing", "disconnected"]
)
def test_reference_ambiguity_never_deletes(case):
    board = tree_board()
    q = "Remove the right subtree"
    nodes = board["objects"]
    if case == "tie":
        nodes[2]["data"]["x"] = nodes[1]["data"]["x"]
        q = "Remove the left node"
    elif case == "cycle":
        nodes[4]["semantic"]["relationships"] = [{"type": "parent_of", "targetId": "root"}]
    elif case == "multi_parent":
        nodes[1]["semantic"]["relationships"] = [{"type": "parent_of", "targetId": "right_left"}]
    elif case == "student":
        nodes[3]["author"] = "student"
    elif case == "missing":
        nodes[0]["semantic"]["relationships"] = []
    else:
        nodes[2]["semantic"]["relationships"] = []
    previous = deepcopy(board)
    with pytest.raises(Clarification):
        resolve_reference(q, board)
    assert board == previous


def test_provider_one_repair_validates_commands_and_sanitizes_transport_errors():
    calls = []
    output = {
        "narration": "A right triangle.",
        "operations": [],
        "isFinal": True,
        "check": None,
    }

    def transport(payload):
        calls.append(payload)
        return "invalid" if len(calls) == 1 else json.dumps(output)

    planner = GeminiPlanner(
        Settings(_env_file=None, gemini_api_key="test-key", gemini_model="test-model"), transport
    )
    plan = planner.next({}, lambda p: p)
    assert plan.isFinal and len(calls) == 2
    assert calls[0]["store"] is False
    planner.transport = lambda p: "bad"
    with pytest.raises(ProviderFailure, match="after one repair"):
        planner.next({}, lambda p: p)

    def failed(payload):
        raise OSError("SECRET local path and provider payload")

    planner.transport = failed
    with pytest.raises(ProviderFailure) as error:
        planner.next({}, lambda p: p)
    assert "SECRET" not in str(error.value)


def test_expiry_polling_does_not_extend_and_late_work_cannot_publish():
    async def scenario():
        now = [1000.0]
        service = TeachingService(Settings(_env_file=None), clock=lambda: now[0])
        s = await service.create(CreateSession(requestId=key()))
        t = await service.question(
            s["id"], Question(requestId=key(), baseRevision=0, question="binary tree")
        )
        now[0] += 241
        record = service.get(s["id"])
        assert service.turn_view(record, t["turnId"])["status"] == "failed"
        await asyncio.sleep(0)
        assert record.turns[t["turnId"]]["segments"] == []
        now[0] += 3600
        service.cleanup()
        assert not service.sessions and not service.creations
        await service.close()

    asyncio.run(scenario())


def test_model_cannot_forge_evidence_or_destroy_board():
    async def scenario():
        service = TeachingService(Settings(_env_file=None))
        s = await service.create(CreateSession(requestId=key()))
        record = service.get(s["id"])
        t = {
            "id": key(),
            "student": key(),
            "question": "hello",
            "projected": tree_board(),
            "segments": [],
            "operations": 0,
        }
        for payload in [
            {"operations": [{"type": "erase_object", "commandId": "erase", "objectId": "root"}]},
            {
                "operations": [],
                "learnerUpdate": {
                    "conceptId": "binary_tree",
                    "understanding": "demonstrated",
                    "misconception": None,
                    "evidenceMessageId": key(),
                },
            },
        ]:
            with pytest.raises(ValueError):
                service.prepare(SegmentPlan(narration="Test.", isFinal=True, **payload), record, t)
        await service.close()

    asyncio.run(scenario())


def test_shared_teaching_contract_fixtures_and_exports():
    data = json.loads((REPO_ROOT / "fixtures/teaching.json").read_text(encoding="utf-8"))
    for name, model in [("plan", SegmentPlan), ("session", SessionView), ("turn", TurnView)]:
        for payload in data[name]["valid"]:
            model.model_validate(payload)
        for payload in data[name]["invalid"]:
            with pytest.raises(ValidationError):
                model.model_validate(payload)
    for name, model in [
        ("session", SessionView),
        ("turn", TurnView),
        ("segment-plan", SegmentPlan),
    ]:
        assert (
            json.loads((REPO_ROOT / f"contracts/{name}.v1.schema.json").read_text())
            == model.model_json_schema()
        )


def test_admission_budget_and_live_evidence_rubric():
    async def scenario():
        settings = Settings(
            _env_file=None, app_mode="live", gemini_api_key="test", gemini_model="test"
        )
        planner = GeminiPlanner(
            settings,
            lambda p: json.dumps(
                {
                    "narration": "At most two children; zero or one is allowed.",
                    "operations": [],
                    "isFinal": True,
                    "check": "Can a leaf have zero children?",
                }
            ),
        )
        service = TeachingService(settings, planner=planner)
        sessions = [await service.create(CreateSession(requestId=key())) for _ in range(3)]
        question = "A binary tree always has exactly two children"
        turns = []
        for s in sessions[:2]:
            turns.append(
                await service.question(
                    s["id"], Question(requestId=key(), baseRevision=0, question=question)
                )
            )
        with pytest.raises(SessionError) as error:
            await service.question(
                sessions[2]["id"], Question(requestId=key(), baseRevision=0, question=question)
            )
        assert error.value.status == 429
        await asyncio.gather(*list(service.tasks))
        assert service.jobs == 0
        record = service.get(sessions[0]["id"])
        segment = record.turns[turns[0]["turnId"]]["segments"][0]
        assert segment["learnerUpdate"]["misconception"] == "suspected"
        assert record.concepts == {}  # Wait for actual text-delivery acknowledgement.
        await service.deliver(
            record.id,
            Delivery(
                requestId=key(),
                baseRevision=0,
                turnId=turns[0]["turnId"],
                epoch=turns[0]["epoch"],
                segmentIndex=0,
            ),
        )
        assert record.concepts["binary_tree"]["misconception"] == "suspected"
        await service.close()

    asyncio.run(scenario())
