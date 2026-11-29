"""M2.1 acceptance via mocked Gemini REST, real API/reducers and authored safe scenes."""

import json
import os
import time

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError
from test_teaching import deliver, key, lesson, poll, ready, session

from app.config import REPO_ROOT, Settings
from app.main import create_app
from app.providers.teaching import GeminiPlanner, ProviderFailure, fixture_plan, response_text
from app.schemas.teaching import SegmentPlan, TeachingContext


@pytest.fixture
def mocked():
    contexts, payloads = [], []
    settings = Settings(_env_file=None, app_mode="live", gemini_api_key="test", gemini_model="test")
    app = create_app(settings)

    def transport(payload):
        context, _ = json.JSONDecoder().raw_decode(
            payload["input"].split("Teaching context JSON:\n", 1)[1]
        )
        TeachingContext.model_validate(context)
        contexts.append(context)
        payloads.append(payload)
        return fixture_plan(context).model_dump_json(exclude_unset=True)

    app.state.teaching.planner = GeminiPlanner(settings, transport)
    with TestClient(app) as client:
        yield client, contexts, payloads


@pytest.mark.parametrize(
    "question,topic,expected_kind,stages",
    [
        ("Explain binary search in Hinglish", "Binary search", "rectangle", 3),
        (
            "Generate a step-by-step Pythagorean theorem diagram",
            "Pythagorean theorem",
            "polygon",
            3,
        ),
        (
            "Explain TCP congestion control with an incremental graph",
            "TCP congestion control",
            "function",
            2,
        ),
        ("Explain gradient descent using a visual analogy", "Gradient descent", "function", 2),
    ],
)
def test_initial_incremental_lessons_through_gemini_adapter(
    mocked, question, topic, expected_kind, stages
):
    client, contexts, payloads = mocked
    s = lesson(client, session(client), question)
    assert s["lesson"]["topic"] == topic
    assert s["lesson"]["learningObjectives"] and s["lesson"]["outline"]
    assert any(o["data"]["kind"] == expected_kind for o in s["board"]["objects"])
    assert len(contexts) == stages
    assert contexts[0]["board"]["objects"] == [] and contexts[0]["completedSegments"] == []
    assert contexts[1]["board"]["objects"] and len(contexts[1]["completedSegments"]) == 1
    assert all(c["topic"] == topic and c["academicTerminologyLanguage"] == "en" for c in contexts)
    assert all(c["language"] == "hinglish" for c in contexts)
    if topic == "TCP congestion control":
        curves = [o for o in s["board"]["objects"] if o["data"]["kind"] == "function"]
        assert len(curves) == 1 and curves[0]["revision"] == 2
        assert curves[0]["data"]["expression"] == "4*x"
    if topic == "Gradient descent":
        assert len([o for o in s["board"]["objects"] if o["semantic"]["label"] == "iterate"]) == 1
    if topic == "Binary search":
        assert "sorted array" in s["messages"][1]["text"].lower()
        assert "12" in s["messages"][1]["text"]
        assert len([o for o in s["board"]["objects"] if o["highlighted"]]) == 1
    schema = payloads[0]["response_format"]["schema"]
    assert schema["properties"]["operations"]["type"] == "array"
    assert "DrawingCommand" not in schema["properties"]  # Reused union, not a parallel command API.
    assert "operationsJson" not in schema["properties"]
    assert "DrawCircle" in schema["$defs"]
    assert "Never invent document citations" in payloads[0]["system_instruction"]


def test_contextual_question_reuses_diagram_and_delivered_history(mocked):
    client, contexts, _ = mocked
    s = lesson(client, session(client), "Explain binary search")
    original_ids = [o["id"] for o in s["board"]["objects"]]
    lesson_id = s["lesson"]["lessonId"]
    s = lesson(client, s, "Why does the sorted order matter here?")
    assert s["lesson"]["lessonId"] == lesson_id
    assert [o["id"] for o in s["board"]["objects"]] == original_ids
    assert len(contexts[-1]["completedSegments"]) == 3
    assert any(m["role"] == "student" for m in contexts[-1]["messages"])
    assert contexts[-1]["board"]["revision"] > 0


def test_unsupported_demo_followup_does_not_pretend_to_answer_arbitrary_questions(mocked):
    client, _, _ = mocked
    s = lesson(client, session(client), "Explain binary search")
    board = s["board"]
    s = lesson(client, s, "What is the weather tomorrow?")
    assert "Demo cannot answer this follow-up" in s["messages"][-1]["text"]
    assert s["board"] == board


def test_highlight_spoken_description_resolves_actual_curve_id(mocked):
    client, _, _ = mocked
    s = lesson(client, session(client), "Explain TCP congestion control")
    curve = next(o for o in s["board"]["objects"] if o["data"]["kind"] == "function")
    t = ready(client, s, "Highlight the curve showing congestion window")
    segment = t["segments"][0]
    assert segment["referencedObjectIds"] == [curve["id"]]
    assert segment["operations"][0]["objectId"] == curve["id"]
    assert segment["lessonId"] == s["lesson"]["lessonId"] and segment["turnId"] == t["turnId"]
    assert segment["cues"][0]["phrase"] in segment["narration"]
    s = deliver(client, s, t, 0)
    assert next(o for o in s["board"]["objects"] if o["id"] == curve["id"])["highlighted"]


def test_visual_counterexample_for_student_misconception(mocked):
    client, _, _ = mocked
    s = lesson(client, session(client), "Explain binary tree")
    ids = {o["id"] for o in s["board"]["objects"]}
    s = lesson(client, s, "A binary tree always has exactly two children")
    assert ids.issubset({o["id"] for o in s["board"]["objects"]})
    assert any(o["semantic"]["label"] == "leaf with zero children" for o in s["board"]["objects"])
    assert s["concepts"][0]["misconception"] == "suspected"
    assert s["messages"][-1]["check"]


def test_cues_and_provenance_repair_before_publication(mocked):
    client, _, _ = mocked
    service = client.app.state.teaching
    s = session(client)
    attempts = []

    def transport(payload):
        attempts.append(payload)
        plan = {
            "narration": "A supplied source describes a sorted array.",
            "operations": [],
            "isFinal": True,
            "sourceReferences": [
                {
                    "documentId": "notes",
                    "page": 8 if len(attempts) == 1 else 7,
                    "chunkId": "chunk-7",
                }
            ],
        }
        return json.dumps(plan)

    service.planner.transport = transport
    body = {
        "requestId": key(),
        "baseRevision": 0,
        "question": "Explain the provided notes",
        "topic": "Searching",
        "documentContext": [
            {
                "documentId": "notes",
                "page": 7,
                "chunkId": "chunk-7",
                "text": "Binary search requires sorted data.",
            }
        ],
    }
    t = client.post(f"/api/v1/sessions/{s['id']}/turns", json=body).json()
    t = poll(client, s, t["turnId"])
    assert len(attempts) == 2
    assert client.get(f"/api/v1/sessions/{s['id']}").json()["messages"][-1]["role"] == "student"
    s = deliver(client, s, t, 0)
    assert s["messages"][-1]["sourceReferences"][0]["page"] == 7
    assert session(client)["messages"] == []


def test_model_assessment_requires_delivered_check_and_literal_student_evidence(mocked):
    client, contexts, _ = mocked
    s = lesson(client, session(client), "Explain gradient descent")
    check = s["messages"][-1]
    service = client.app.state.teaching
    snapshots = []

    def transport(payload):
        context, _ = json.JSONDecoder().raw_decode(
            payload["input"].split("Teaching context JSON:\n", 1)[1]
        )
        snapshots.append(context)
        correct = "opposite" in context["question"]
        return SegmentPlan(
            narration=(
                "Check the valley: moving opposite the slope reduces "
                "local loss for a small enough step."
            ),
            operations=[],
            isFinal=True,
            check="What can happen if the learning rate is too large?"
            if correct
            else "Which direction is downhill?",
            learnerUpdate={
                "conceptId": "gradient_descent",
                "understanding": "demonstrated" if correct else "developing",
                "misconception": "dismissed" if correct else "suspected",
                "description": "Student thinks uphill reduces loss.",
                "evidenceMessageId": context["studentMessageId"],
                "evidenceQuote": context["question"],
            },
        ).model_dump_json()

    service.planner.transport = transport

    def answer(text, message):
        t = client.post(
            f"/api/v1/sessions/{s['id']}/turns",
            json={
                "requestId": key(),
                "baseRevision": s["boardRevision"],
                "question": text,
                "responseToMessageId": message,
            },
        ).json()
        return poll(client, s, t["turnId"])

    t = answer("I think uphill reduces loss", check["id"])
    assert client.get(f"/api/v1/sessions/{s['id']}").json()["concepts"] == []
    s = deliver(client, s, t, 0)
    assert s["concepts"][0]["assessment"] == "model_hypothesis"
    assert s["concepts"][0]["misconception"] == "suspected"
    t = answer("Move opposite the slope to reduce local loss", s["messages"][-1]["id"])
    s = deliver(client, s, t, 0)
    assert s["concepts"][0]["misconception"] == "dismissed"
    assert len(s["concepts"][0]["evidenceMessageIds"]) == 2
    assert snapshots[-1]["concepts"][0]["misconception"] == "suspected"
    assert contexts[-1]["proficiency"] == "unspecified"


def test_queued_projection_is_not_teacher_visual_context(mocked):
    client, contexts, _ = mocked
    s = session(client)
    t = ready(client, s, "Explain binary search")
    service = client.app.state.teaching
    record = service.get(s["id"])
    pending = record.turns[t["turnId"]]
    assert pending["projected"]["objects"]
    context = service.context(record, pending)
    assert context["board"]["objects"] == []
    assert context["completedSegments"] == []
    assert context["lesson"]["lessonId"] == t["lesson"]["lessonId"]
    assert context["introducedConceptIds"] == []
    assert context["teachingFocus"]["conceptId"] == "sorted_order"
    deliver(client, s, t, 0)
    after = service.context(record, pending)
    assert after["introducedConceptIds"] == ["sorted_order"]
    assert after["teachingFocus"]["conceptId"] == "midpoint_comparison"


def test_topic_change_does_not_reposition_an_existing_scene_or_reuse_an_old_check(mocked):
    client, _, _ = mocked
    s = lesson(client, session(client), "Explain binary search")
    original_board = s["board"]
    old_check = s["messages"][-1]["id"]
    s = lesson(client, s, "Explain TCP congestion control")
    assert s["board"] == original_board
    assert "Start a fresh session" in s["messages"][-1]["text"]
    response = client.post(
        f"/api/v1/sessions/{s['id']}/turns",
        json={
            "requestId": key(),
            "baseRevision": s["boardRevision"],
            "question": "I think the order matters",
            "responseToMessageId": old_check,
        },
    )
    assert response.status_code == 422


def test_completed_interaction_response_ignores_thoughts_and_rejects_partial_output():
    assert (
        response_text(
            {
                "status": "completed",
                "steps": [
                    {"type": "thought", "summary": [{"type": "text", "text": "private reasoning"}]},
                    {"type": "model_output", "content": [{"type": "text", "text": "segment"}]},
                ],
            }
        )
        == "segment"
    )
    assert (
        response_text(
            {"status": "completed", "outputs": [{"type": "text", "text": "legacy segment"}]}
        )
        == "legacy segment"
    )
    for body in [
        {"status": "incomplete", "steps": []},
        {"status": "failed", "outputs": []},
        {"status": "completed", "steps": []},
    ]:
        with pytest.raises(ProviderFailure):
            response_text(body)


def test_shared_m21_protocol_and_context_fixtures():
    data = json.loads((REPO_ROOT / "fixtures/teaching-m21.json").read_text(encoding="utf-8"))
    for fixture_key, model in [("plan", SegmentPlan), ("context", TeachingContext)]:
        for payload in data[fixture_key]["valid"]:
            model.model_validate(payload)
        for payload in data[fixture_key]["invalid"]:
            with pytest.raises(ValidationError):
                model.model_validate(payload)
    assert (
        json.loads((REPO_ROOT / "contracts/teaching-context.v1.schema.json").read_text())
        == TeachingContext.model_json_schema()
    )


@pytest.mark.parametrize(
    "violation",
    [
        "unknown_id",
        "invented_citation",
        "fabricated_quote",
        "tutor_evidence",
        "unanswered_check",
        "cue",
    ],
)
def test_invalid_generated_work_never_commits(mocked, violation):
    client, _, _ = mocked
    s = lesson(client, session(client), "Explain gradient descent")
    service = client.app.state.teaching
    calls = []

    def transport(payload):
        calls.append(payload)
        context, _ = json.JSONDecoder().raw_decode(
            payload["input"].split("Teaching context JSON:\n", 1)[1]
        )
        plan = {"narration": "Consider the local slope.", "operations": [], "isFinal": True}
        if violation == "unknown_id":
            plan["operations"] = [
                {
                    "type": "highlight_object",
                    "commandId": "bad",
                    "objectId": "not-active",
                    "active": True,
                }
            ]
        elif violation == "invented_citation":
            plan["sourceReferences"] = [{"documentId": "invented", "page": 1, "chunkId": "unknown"}]
        elif violation == "cue":
            plan["cues"] = [{"cueId": "bad", "phrase": "absent", "operationIndices": [0]}]
        else:
            plan["learnerUpdate"] = {
                "conceptId": "gradient_descent",
                "understanding": "developing",
                "misconception": "suspected",
                "description": "Uphill reduces loss",
                "evidenceMessageId": s["messages"][-1]["id"]
                if violation == "tutor_evidence"
                else context["studentMessageId"],
                "evidenceQuote": "fabricated"
                if violation == "fabricated_quote"
                else context["question"],
            }
        return json.dumps(plan)

    service.planner.transport = transport
    body = {
        "requestId": key(),
        "baseRevision": s["boardRevision"],
        "question": "I think uphill reduces loss",
    }
    if violation != "unanswered_check":
        body["responseToMessageId"] = s["messages"][-1]["id"]
    response = client.post(f"/api/v1/sessions/{s['id']}/turns", json=body)
    assert response.status_code == 202
    for _ in range(100):
        turn = client.get(f"/api/v1/sessions/{s['id']}/turns/{response.json()['turnId']}").json()
        if turn["status"] == "failed":
            break
        time.sleep(0.01)
    assert turn["status"] == "failed" and turn["segments"] == []
    assert len(calls) == 2
    canonical = client.get(f"/api/v1/sessions/{s['id']}").json()
    assert canonical["board"] == s["board"] and canonical["concepts"] == []


@pytest.mark.skipif(
    os.getenv("RUN_GEMINI_SMOKE") != "1",
    reason="Opt-in: RUN_GEMINI_SMOKE=1 plus server-only key/model required",
)
def test_optional_live_gemini_smoke():
    settings = Settings(app_mode="live", teaching_provider="gemini")
    if not settings.gemini_api_key or not settings.gemini_model:
        pytest.skip("GEMINI_API_KEY and GEMINI_MODEL are required")
    with TestClient(create_app(settings)) as client:
        s = session(client)
        response = client.post(
            f"/api/v1/sessions/{s['id']}/turns",
            json={
                "requestId": key(),
                "baseRevision": 0,
                "question": "Explain binary search in Hinglish using one small visual step.",
            },
        )
        assert response.status_code == 202
        tid = response.json()["turnId"]
        deadline = time.monotonic() + 60
        while time.monotonic() < deadline:
            turn = client.get(f"/api/v1/sessions/{s['id']}/turns/{tid}").json()
            assert turn["status"] != "failed", turn["error"]
            if turn["segments"]:
                SegmentPlan.model_validate(
                    {
                        k: v
                        for k, v in turn["segments"][0].items()
                        if k not in {"segmentId", "index", "lessonId", "turnId"}
                    }
                )
                delivered = deliver(client, s, turn, 0)
                assert delivered["messages"][-1]["role"] == "tutor"
                break
            time.sleep(0.1)
        else:
            pytest.fail("No validated live segment within deadline")
