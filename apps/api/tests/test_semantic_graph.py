import asyncio
import json
from copy import deepcopy
from uuid import uuid4

import pytest
from pydantic import ValidationError

from app.board.reducer import empty_board, execute_commands
from app.config import Settings
from app.providers.openrouter import OpenRouterPlanner
from app.providers.teaching import ProviderFailure, generate_plan
from app.schemas.board import BoardDocument
from app.schemas.semantic_graph import SemanticGraph
from app.schemas.teaching import CreateSession, Delivery, Question
from app.services import teaching_diagnostics
from app.services.semantic_graph import compile_graph, graph_context
from app.services.teaching import TeachingService
from app.services.teaching_quality import TeachingValidationError
from app.services.visual_compiler import VisualCompiler


def example(strategy):
    return {
        "graphId": "example",
        "nodes": [{"id": n, "label": n} for n in "ABCDE"],
        "edges": [
            {"id": a + b, "source": a, "target": b}
            for a, b in [("A", "B"), ("A", "C"), ("B", "D"), ("B", "E")]
        ],
        "directed": False,
        "layout": "layered",
        "startNodeId": "A",
        "strategy": strategy,
    }


@pytest.mark.parametrize("strategy,order", [("breadth_first", "ABCDE"), ("depth_first", "ABDEC")])
def test_graph_layout_and_complete_traversal_preserve_every_diagram_object(strategy, order):
    board, bindings, visited, frozen = empty_board(), {}, [], None
    for index in range(6):
        operations, layout, delta = compile_graph(
            example(strategy) if index == 0 else None,
            {"lesson": {"lessonId": "lesson"}},
            board,
            bindings,
        )
        assert len(operations) <= 30
        board = execute_commands(board, operations)
        previous = board.get("layout") or {key: [] for key in layout}
        board = BoardDocument.model_validate(
            {**board, "layout": {key: previous[key] + layout[key] for key in layout}}
        ).model_dump(exclude_unset=True)
        bindings.update(delta)
        circles = {
            obj["id"]: obj["data"] for obj in board["objects"] if obj["data"]["kind"] == "circle"
        }
        assert frozen is None or circles == frozen
        frozen = circles
        if index:
            walk = next(value for value in bindings.values() if value.kind == "traversal")
            key = walk.computation["current"]
            visited.append(key.rsplit("_", 1)[1])
            assert [obj["id"] for obj in board["objects"] if obj["highlighted"]] == [
                bindings[key].ids[0]
            ]
    assert "".join(visited) == order
    assert graph_context(board, bindings)["complete"]
    assert len(board["objects"]) == 16


def test_invalid_graph_topology_and_failed_layout_never_commit_partial_work():
    graph = example("breadth_first")
    graph["edges"][0]["target"] = "missing"
    with pytest.raises(ValidationError):
        SemanticGraph.model_validate(graph)
    board = execute_commands(
        empty_board(),
        [
            {
                "type": "draw_rectangle",
                "commandId": "wall",
                "id": "wall",
                "author": "student",
                "data": {"kind": "rectangle", "x": 0, "y": 0, "width": 1200, "height": 800},
            }
        ],
    )
    before, bindings = deepcopy(board), {}
    with pytest.raises(TeachingValidationError):
        compile_graph(example("breadth_first"), {"lesson": {"lessonId": "lesson"}}, board, bindings)
    assert board == before and not bindings


def test_semantic_graph_crosses_real_provider_service_and_delivery_boundaries():
    async def run():
        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="test")

        def transport(payload):
            context = json.loads(
                payload["messages"][1]["content"].split("Teaching context JSON:\n")[1]
            )
            semantic = context["summary"]["semanticGraph"]
            index = context["segmentIndex"]
            last = semantic and semantic["nextStep"] == semantic["totalSteps"] - 1
            schema = payload["response_format"]["json_schema"]["schema"]
            assert "graph" in schema["required"]
            assert schema["properties"]["visualActions"]["maxItems"] == 0
            return json.dumps(
                {
                    "graph": None if semantic else example("breadth_first"),
                    "visualActions": [],
                    "narration": "Follow this computed step.",
                    "teaching": {
                        "conceptId": f"step_{index}",
                        "visualPurpose": "Follow this computed step.",
                    },
                    "continuation": "complete" if last else "continue",
                    "check": None,
                }
            )

        service = TeachingService(settings, OpenRouterPlanner(settings, transport))
        try:
            view = await service.create(CreateSession(requestId=str(uuid4())))
            record = service.get(view["id"])
            result = await service.question(
                record.id,
                Question(requestId=str(uuid4()), baseRevision=0, question="Explain BFS in a graph"),
            )
            turn = record.turns[result["turnId"]]
            for index in range(6):
                await asyncio.gather(*list(service.tasks))
                assert turn["status"] != "failed", turn["error"]
                if not index:
                    assert not record.board["objects"] and not record.visual_keys
                await service.deliver(
                    record.id,
                    Delivery(
                        requestId=str(uuid4()),
                        baseRevision=record.board["revision"],
                        turnId=turn["id"],
                        epoch=turn["epoch"],
                        segmentIndex=index,
                    ),
                )
            assert service.view(record)["activeTurnId"] is None
            assert graph_context(record.board, record.visual_keys[record.lesson["lessonId"]])[
                "complete"
            ]
        finally:
            await service.close()

    asyncio.run(run())


@pytest.mark.parametrize("enabled", [False, True])
def test_opt_in_diagnostics_capture_exact_geometry_error_and_redact_private_data(
    tmp_path, monkeypatch, enabled
):
    monkeypatch.setattr(teaching_diagnostics, "REPO_ROOT", tmp_path)
    bad = {
        "type": "draw_rectangle",
        "id": "bad",
        "data": {"kind": "rectangle", "x": 1190, "y": 10, "width": 100, "height": 100},
    }
    private = 'Unrelated "private" history'
    raw = json.dumps({"secret": "test-credential", "old": private})

    def compile_output(_):
        VisualCompiler(empty_board(), {}, "lesson").emit(bad)

    with pytest.raises(ProviderFailure):
        generate_plan(
            {"messages": [{"id": "old", "text": private}], "studentMessageId": "new"},
            lambda plan: plan,
            lambda _: raw,
            lambda prompt: {},
            "test",
            compile_output,
            diagnostics=enabled,
            diagnostic_secrets=("test-credential",),
        )
    files = list(tmp_path.rglob("*.json"))
    assert len(files) == (2 if enabled else 0)
    for path in files:
        content = path.read_text(encoding="utf-8")
        evidence = json.loads(content)
        assert "test-credential" not in content and "private" not in content
        assert evidence["validationStage"] == "compiler"
        assert evidence["compiledCommands"][-1]["data"]["x"] == 1190
        assert evidence["errors"][0]["loc"][-1] == "data"
        assert evidence["errors"][0]["msg"] == "Value error, Object must fit within 1200x800"
