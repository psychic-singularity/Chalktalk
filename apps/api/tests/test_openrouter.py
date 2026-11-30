import asyncio
import json
import os
from copy import deepcopy
from urllib.error import HTTPError
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.config import Settings
from app.providers.openrouter import (
    ARRAY_VISUAL_EXAMPLE,
    FORMAT_EXAMPLE,
    OpenRouterPlanner,
    compile_visual_batch,
    completion_text,
)
from app.providers.teaching import GeminiPlanner, ProviderFailure, provider_schema, repair_feedback
from app.schemas.teaching import CreateSession, Delivery, Question, SegmentPlan
from app.services.teaching import TeachingService
from app.services.teaching_quality import validate_teaching


@pytest.mark.parametrize(
    ("reason", "expected"),
    [
        ("length", "hit its output limit"),
        ("content_filter", "content filter"),
        ("tool_calls", "tool call"),
        ("error", "provider error"),
        (None, "finish_reason=unknown"),
        ("PRIVATE_PROVIDER_PAYLOAD", "finish_reason=unknown"),
        ({"secret": "PRIVATE_PROVIDER_PAYLOAD"}, "finish_reason=unknown"),
    ],
)
def test_incomplete_completion_reports_safe_reason_without_returning_content(reason, expected):
    with pytest.raises(ProviderFailure) as error:
        completion_text(
            {
                "choices": [{"finish_reason": reason, "message": {"content": "PRIVATE"}}],
                "usage": {"completion_tokens": 8192},
            }
        )
    message = str(error.value)
    assert expected in message
    assert "completion_tokens=8192" in message
    assert "PRIVATE" not in message


@pytest.mark.parametrize("tokens", [None, True, -1, 1.5, "PRIVATE", {}, 1_000_000_001])
def test_incomplete_completion_omits_invalid_usage_metadata(tokens):
    with pytest.raises(ProviderFailure) as error:
        completion_text(
            {
                "choices": [{"finish_reason": "length", "message": {"content": "PRIVATE"}}],
                "usage": {"completion_tokens": tokens},
            }
        )
    assert "completion_tokens" not in str(error.value)
    assert "PRIVATE" not in str(error.value)


@pytest.mark.parametrize("choices", [None, {}, [], [None], [{}, {}]])
def test_malformed_completion_envelopes_fail_explicitly(choices):
    with pytest.raises(ProviderFailure, match="invalid completion envelope"):
        completion_text({"choices": choices})


def test_truncated_completion_does_not_retry_or_publish_partial_plan():
    calls = []

    def transport(payload):
        calls.append(payload)
        return completion_text(
            {"choices": [{"finish_reason": "length", "message": {"content": "partial"}}]}
        )

    planner = OpenRouterPlanner(Settings(_env_file=None, openrouter_api_key="test"), transport)
    with pytest.raises(ProviderFailure, match="finish_reason=length"):
        planner.next({}, lambda plan: pytest.fail("Partial plan must not be validated"))
    assert len(calls) == 1
    assert calls[0]["max_tokens"] == 8192


@pytest.mark.parametrize("repair", ["advance", "clarify", "fail"])
def test_array_noop_repair_uses_committed_scene_and_preserves_state(repair):
    async def run():
        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="test")
        calls = []

        def transport(payload):
            calls.append(payload)
            context, _ = json.JSONDecoder().raw_decode(
                payload["messages"][1]["content"].split("Teaching context JSON:\n")[1]
            )
            if len(calls) == 1:
                policy = payload["messages"][0]["content"]
                assert "one ensure_node box with role array_cell per element" in policy
                assert "For graph examples, start" in policy
                assert "Placement columns are 0-4 only" in policy
                assert "never reuse occupied slots" in policy
                assert "ensure_equation" in policy
                assert json.dumps(ARRAY_VISUAL_EXAMPLE) in policy
            else:
                assert context["introducedConceptIds"] == ["array_iteration"]
                assert len(context["board"]["objects"]) == 6
                assert len(context["summary"]["visualCatalog"]) == 3
                assert context["completedSegments"]
            if len(calls) == 3:
                message = payload["messages"][-1]["content"]
                feedback = json.loads(message.split("\nRepair JSON:\n")[1])
                assert feedback["code"] == "no_teaching_progress"
                assert feedback["path"] == "visualActions"
                assert "summary.visualCatalog keys/content and board.objects" in message
                assert "already-active highlights" in message
                assert "rename the concept to evade" in message
                assert "teaching=null" in message
                assert "rejected candidate was never applied" in message
                if repair == "advance":
                    return json.dumps(
                        {**deepcopy(ARRAY_VISUAL_EXAMPLE[1]), "continuation": "complete"}
                    )
                if repair == "clarify":
                    return json.dumps(
                        {
                            "narration": "An index gives a cell's position, starting at zero. "
                            "It is different from the stored value.",
                            "visualActions": [],
                            "teaching": None,
                            "check": None,
                            "continuation": "continue",
                        }
                    )
            # Repeating identical ensures/highlight must still fail after one repair.
            return json.dumps(deepcopy(ARRAY_VISUAL_EXAMPLE[0]))

        service = TeachingService(settings, OpenRouterPlanner(settings, transport))
        try:
            view = await service.create(CreateSession(requestId=str(uuid4())))
            record = service.get(view["id"])
            result = await service.question(
                record.id,
                Question(
                    requestId=str(uuid4()),
                    baseRevision=0,
                    question="Explain an array iteration",
                ),
            )
            await asyncio.gather(*list(service.tasks))
            turn_id = result["turnId"]
            await service.deliver(
                record.id,
                Delivery(
                    requestId=str(uuid4()),
                    baseRevision=0,
                    turnId=turn_id,
                    epoch=record.epoch,
                    segmentIndex=0,
                ),
            )
            committed = deepcopy(record.board)
            bindings = deepcopy(record.visual_keys)
            await asyncio.gather(*list(service.tasks))
            assert len(calls) == 3
            assert record.board == committed and record.visual_keys == bindings
            result = service.turn_view(record, turn_id)
            if repair == "fail":
                assert result["status"] == "failed"
                assert result["error"]["code"] == "no_teaching_progress"
                assert len(result["segments"]) == 1
                return
            assert result["error"] is None and len(result["segments"]) == 2
            operations = result["segments"][1]["operations"]
            if repair == "clarify":
                assert operations == []
                return
            assert operations and all(
                op["type"] in {"update_object", "highlight_object"} for op in operations
            )
            await service.deliver(
                record.id,
                Delivery(
                    requestId=str(uuid4()),
                    baseRevision=record.board["revision"],
                    turnId=turn_id,
                    epoch=record.epoch,
                    segmentIndex=1,
                ),
            )
            before = {obj["id"]: obj for obj in committed["objects"]}
            after = {obj["id"]: obj for obj in record.board["objects"]}
            assert before.keys() == after.keys()
            old_focus = {identity for identity, obj in before.items() if obj["highlighted"]}
            new_focus = {identity for identity, obj in after.items() if obj["highlighted"]}
            assert len(old_focus) == len(new_focus) == 1 and old_focus.isdisjoint(new_focus)
            for identity in before:
                for axis in ("x", "y", "width", "height"):
                    assert before[identity]["data"].get(axis) == after[identity]["data"].get(axis)
            labels = [obj["data"].get("text") for obj in after.values()]
            assert "0: 2" in labels and "1: 5 [L,P]" in labels and "2: 9 [R]" in labels
        finally:
            await service.close()

    asyncio.run(run())


def test_provider_selection_is_explicit_and_defaults_to_requested_nemotron():
    settings = Settings(_env_file=None)
    service = TeachingService(settings)
    assert isinstance(service.planner, OpenRouterPlanner)
    assert settings.openrouter_model == "nvidia/nemotron-3.5-lightning"
    assert isinstance(
        TeachingService(Settings(_env_file=None, teaching_provider="gemini")).planner, GeminiPlanner
    )
    assert Settings(
        _env_file=None, openrouter_model="google/gemma-4-31b-it:free"
    ).openrouter_model.endswith(":free")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, openrouter_model="https://invalid/model")


def test_complete_prompt_example_has_exact_cues_and_canonical_commands():
    plan = SegmentPlan.model_validate(FORMAT_EXAMPLE)
    validate_teaching(plan, {})


def test_single_declared_reason_compiles_to_valid_spoken_cue_without_model_duplication():
    provider_plan = deepcopy(FORMAT_EXAMPLE)
    provider_plan.pop("cues")
    provider_plan["narration"] = "BFS visits neighboring nodes before going to the next level."
    plan = SegmentPlan.model_validate_json(compile_visual_batch(json.dumps(provider_plan)))
    validate_teaching(plan, {})
    assert plan.narration.startswith(plan.teaching.visualPurpose + " ")
    assert plan.cues[0].phrase == plan.teaching.visualPurpose
    assert plan.cues[0].operationIndices == [0]
    assert plan.operations[0].id == "example-cell"


def test_compiler_never_overwrites_invalid_explicit_cues_or_invents_a_visual_reason():
    plan = deepcopy(FORMAT_EXAMPLE)
    plan["cues"][0]["phrase"] = "not spoken"
    with pytest.raises(ValidationError):
        SegmentPlan.model_validate_json(compile_visual_batch(json.dumps(plan)))
    plan.pop("cues")
    plan.pop("teaching")
    parsed = SegmentPlan.model_validate_json(compile_visual_batch(json.dumps(plan)))
    with pytest.raises(ValueError, match="missing_triggers"):
        validate_teaching(parsed, {})


def test_compiled_narration_limits_are_validated_without_truncation():
    plan = deepcopy(FORMAT_EXAMPLE)
    plan.pop("cues")
    plan["narration"] = "x" * 600
    with pytest.raises(ValidationError):
        SegmentPlan.model_validate_json(compile_visual_batch(json.dumps(plan)))


def test_bfs_creation_and_completion_failures_get_specific_repair_instructions():
    feedback = repair_feedback(ValueError("Creation needs a fresh local ID and semantics"))
    assert feedback["code"] == "invalid_creation"
    assert "semantic" in feedback["hint"] and "ID" in feedback["hint"]
    invalid = deepcopy(FORMAT_EXAMPLE)
    invalid["isFinal"] = True
    with pytest.raises(ValidationError) as error:
        SegmentPlan.model_validate(invalid)
    feedback = repair_feedback(error.value)
    assert feedback["code"] == "invalid_completion"
    assert "isFinal" in feedback["hint"] and "continue" in feedback["hint"]


def test_structured_request_reuses_schema_prompt_and_single_repair_budget():
    calls = []

    def transport(payload):
        calls.append(payload)
        return (
            "invalid"
            if len(calls) == 1
            else json.dumps(
                {"narration": "Let's start with a sorted array.", "operations": [], "isFinal": True}
            )
        )

    planner = OpenRouterPlanner(
        Settings(_env_file=None, openrouter_api_key="TEST_SECRET"), transport
    )
    plan = planner.next({}, lambda p: p)
    assert plan.isFinal and len(calls) == 2
    payload = calls[0]
    assert payload["model"] == "nvidia/nemotron-3.5-lightning"
    assert payload["provider"] == {
        "require_parameters": True,
        "order": ["Fireworks"],
        "allow_fallbacks": False,
    }
    assert payload["reasoning"] == {"enabled": False}
    assert payload["response_format"]["json_schema"]["strict"] is True
    assert {"continuation", "teaching"}.issubset(
        payload["response_format"]["json_schema"]["schema"]["required"]
    )
    assert "EnsureNode" in payload["response_format"]["json_schema"]["schema"]["$defs"]
    assert payload["messages"][0]["role"] == "system"
    assert "Repair JSON" in calls[1]["messages"][-1]["content"]
    assert calls[1]["messages"][-2] == {"role": "assistant", "content": "invalid"}
    assert "TEST_SECRET" not in json.dumps(calls)
    schema = payload["response_format"]["json_schema"]["schema"]
    assert "cues" not in schema["properties"]
    assert "anyOf" not in schema  # Keep the provider's root object schema intact.
    assert "operations" not in schema["properties"]
    assert "visualActions" in schema["required"]
    assert "DrawCircle" not in schema["$defs"]
    # M1 and legacy wire contracts still accept omitted creation metadata.
    assert "semantic" not in provider_schema()["$defs"]["DrawCircle"]["required"]


def test_explicit_model_routing_and_reasoning_are_configurable_without_fallback():
    calls = []

    def transport(payload):
        calls.append(payload)
        return json.dumps({"narration": "One step.", "operations": [], "isFinal": True})

    settings = Settings(
        _env_file=None,
        openrouter_api_key="test",
        openrouter_model="google/gemma-4-31b-it:free",
        openrouter_upstream="auto",
        openrouter_reasoning="default",
    )
    OpenRouterPlanner(settings, transport).next({}, lambda p: p)
    assert calls[0]["model"] == settings.openrouter_model
    assert calls[0]["provider"] == {"require_parameters": True, "allow_fallbacks": False}
    assert "reasoning" not in calls[0]


def test_generation_projection_respects_delivered_evidence_sources_and_remaining_budget():
    calls = []

    def transport(payload):
        calls.append(payload)
        return json.dumps({"narration": "One step.", "operations": [], "isFinal": True})

    planner = OpenRouterPlanner(Settings(_env_file=None, openrouter_api_key="test"), transport)
    planner.next(
        {"segmentIndex": 7, "remainingSegments": 1, "summary": {"remainingOperations": 2}},
        lambda p: p,
    )
    schema = calls[0]["response_format"]["json_schema"]["schema"]
    assert schema["properties"]["sourceReferences"]["maxItems"] == 0
    assert schema["properties"]["learnerUpdate"] == {"type": "null"}
    assert schema["properties"]["lesson"] == {"type": "null"}
    assert "isFinal" not in schema["properties"]
    assert schema["properties"]["continuation"]["enum"] == ["complete", "awaiting_answer"]
    assert schema["properties"]["visualActions"]["maxItems"] == 2
    assert (
        "anyOf" in provider_schema()["$defs"]["HighlightObject"]["properties"]["expectedRevision"]
    )
    references = json.dumps(schema["properties"]["visualActions"]["items"])
    assert "ClearBoard" not in references and "EraseObject" not in references
    assert "EnsureNode" in references and "Highlight" in references


@pytest.mark.parametrize("violation", ["missing_id", "missing_semantic", "completion", "lesson"])
def test_bfs_repair_and_delivered_context_preserve_object_ids(violation):
    async def scenario():
        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="test")
        calls = []
        reason = "Start node banate hain taaki BFS ka starting point clear ho."
        first = {
            "narration": reason,
            "operations": [
                {
                    "type": "draw_circle",
                    "commandId": "node",
                    "id": "start-node",
                    "data": {"kind": "circle", "x": 200, "y": 200, "radius": 30},
                    "semantic": {"label": "BFS start node", "role": "graph_node"},
                }
            ],
            "teaching": {"conceptId": "graph_start", "visualPurpose": reason},
            "isFinal": False,
            "continuation": "continue",
        }

        def transport(payload):
            calls.append(payload)
            context = json.loads(
                payload["messages"][1]["content"]
                .split("Teaching context JSON:\n")[1]
                .split("\nRepair JSON:")[0]
            )
            if len(calls) == 1:
                invalid = deepcopy(first)
                if violation.startswith("missing_"):
                    invalid["operations"][0].pop(violation.removeprefix("missing_"))
                elif violation == "completion":
                    invalid["isFinal"] = True
                else:
                    invalid["lesson"] = {**context["lesson"], "lessonId": "invented"}
                return json.dumps(invalid)
            if len(calls) == 2:
                assert not context["board"]["objects"]
                feedback = json.loads(
                    payload["messages"][-1]["content"].split("\nRepair JSON:\n")[1]
                )
                expected = (
                    "invalid_creation"
                    if violation.startswith("missing_")
                    else "invalid_completion"
                    if violation == "completion"
                    else "invalid_lesson_identity"
                )
                assert feedback["code"] == expected
                return json.dumps(first)
            assert context["introducedConceptIds"] == ["graph_start"]
            object_id = context["board"]["objects"][0]["id"]
            return json.dumps(
                {
                    "narration": reason,
                    "isFinal": True,
                    "continuation": "complete",
                    "operations": [
                        {
                            "type": "highlight_object",
                            "commandId": "visit",
                            "objectId": object_id,
                            "active": True,
                        }
                    ],
                    "teaching": {
                        "conceptId": "bfs_visit",
                        "prerequisiteConceptIds": ["graph_start"],
                        "visualPurpose": reason,
                    },
                }
            )

        service = TeachingService(settings, OpenRouterPlanner(settings, transport))
        session = await service.create(CreateSession(requestId=str(uuid4())))
        record = service.get(session["id"])
        turn = await service.question(
            record.id,
            Question(requestId=str(uuid4()), baseRevision=0, question="Explain bfs in graph"),
        )
        await asyncio.gather(*list(service.tasks))
        assert len(service.turn_view(record, turn["turnId"])["segments"]) == 1
        assert not record.board["objects"]
        await service.deliver(
            record.id,
            Delivery(
                requestId=str(uuid4()),
                baseRevision=0,
                turnId=turn["turnId"],
                epoch=record.epoch,
                segmentIndex=0,
            ),
        )
        object_id = record.board["objects"][0]["id"]
        await asyncio.gather(*list(service.tasks))
        await service.deliver(
            record.id,
            Delivery(
                requestId=str(uuid4()),
                baseRevision=record.board["revision"],
                turnId=turn["turnId"],
                epoch=record.epoch,
                segmentIndex=1,
            ),
        )
        assert len(calls) == 3 and len(record.board["objects"]) == 1
        assert record.board["objects"][0]["id"] == object_id
        assert record.board["objects"][0]["highlighted"]
        await service.close()

    asyncio.run(scenario())


@pytest.mark.parametrize("status", [400, 401, 402, 403, 404, 422, 429, 502])
def test_transport_errors_are_actionable_and_never_echo_provider_payload(monkeypatch, status):
    def failed(request, timeout):
        assert request.full_url == "https://openrouter.ai/api/v1/chat/completions"
        assert request.get_header("Authorization") == "Bearer TEST_SECRET"
        assert timeout == 25
        raise HTTPError(request.full_url, status, "PRIVATE_PROVIDER_PAYLOAD", {}, None)

    monkeypatch.setattr("app.providers.openrouter.urlopen", failed)
    planner = OpenRouterPlanner(Settings(_env_file=None, openrouter_api_key="TEST_SECRET"))
    with pytest.raises(ProviderFailure) as error:
        planner.next({}, lambda p: p)
    assert f"HTTP {status}" in str(error.value)
    assert "PRIVATE" not in str(error.value) and "TEST_SECRET" not in str(error.value)


@pytest.mark.parametrize(
    "body",
    [
        {"choices": []},
        {"choices": [{"finish_reason": "length", "message": {"content": "partial"}}]},
        {"choices": [{"finish_reason": "stop", "message": {"refusal": "no", "content": ""}}]},
        {"error": {"code": 402, "message": "PRIVATE"}},
    ],
)
def test_bad_completions_do_not_become_teaching(body):
    with pytest.raises(ProviderFailure):
        completion_text(body)


def test_only_assistant_text_is_returned():
    assert (
        completion_text(
            {
                "choices": [
                    {
                        "finish_reason": "stop",
                        "message": {
                            "content": '{"narration":"Hi"}',
                            "reasoning": "PRIVATE_REASONING",
                        },
                    }
                ]
            }
        )
        == '{"narration":"Hi"}'
    )


def test_missing_openrouter_key_does_not_fall_back_to_gemini():
    planner = OpenRouterPlanner(
        Settings(
            _env_file=None,
            openrouter_api_key=None,
            gemini_api_key="other-key",
            gemini_model="other-model",
        )
    )
    with pytest.raises(ProviderFailure, match="OPENROUTER_API_KEY"):
        planner.next({}, lambda p: p)


@pytest.mark.skipif(os.getenv("RUN_OPENROUTER_SMOKE") != "1", reason="Opt-in live OpenRouter smoke")
def test_optional_live_openrouter_smoke():
    import asyncio
    from uuid import uuid4

    async def scenario():
        service = TeachingService(Settings(app_mode="live", teaching_provider="openrouter"))
        session = await service.create(CreateSession(requestId=str(uuid4()), language="en"))
        record = service.get(session["id"])
        turn = await service.question(
            record.id,
            Question(
                requestId=str(uuid4()),
                baseRevision=0,
                question="Explain binary search using one short visual step.",
            ),
        )
        await asyncio.gather(*list(service.tasks))
        view = service.turn_view(record, turn["turnId"])
        await service.close()
        assert view["segments"], view["error"]

    asyncio.run(scenario())
