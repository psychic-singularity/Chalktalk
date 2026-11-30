"""Authored array/BFS/DFS acceptance scenes; no provider calls or lesson templates."""

import json
from copy import deepcopy

import pytest

from app.board.reducer import data_bounds, empty_board, execute_commands
from app.config import REPO_ROOT
from app.schemas.board import BoardDocument
from app.services.semantic_graph import compile_graph
from app.services.text_layout import text_height
from tests.test_semantic_graph import example
from tests.test_visual_compiler import apply_stage


def scenes():
    result = {}
    array, bindings, stages = empty_board(), {}, []
    actions = [
        {
            "action": "ensure_node",
            "key": f"cell_{i}",
            "label": f"{i}: {value} [L]" if i == 0 else f"{i}: {value}",
            "shape": "box",
            "role": "array_cell",
            "placement": {"row": 1, "column": i},
        }
        for i, value in enumerate([2, 5, 8, 12, 19])
    ]
    array, bindings, _ = apply_stage(array, bindings, actions)
    stages.append(deepcopy(array))
    array, bindings, _ = apply_stage(
        array,
        bindings,
        [
            {"action": "ensure_node", "key": "cell_2", "label": "2: 8 [MID]"},
            {"action": "highlight", "key": "cell_2", "active": True},
        ],
    )
    stages.append(deepcopy(array))
    result["Binary search array"] = stages
    for strategy in ("breadth_first", "depth_first"):
        board, bindings, stages = empty_board(), {}, []
        for i in range(6):
            commands, layout, delta = compile_graph(
                example(strategy) if i == 0 else None,
                {"lesson": {"lessonId": "authored-polish"}},
                board,
                bindings,
            )
            board = execute_commands(board, commands)
            previous = board.get("layout") or {key: [] for key in layout}
            board = BoardDocument.model_validate(
                {**board, "layout": {key: previous[key] + layout[key] for key in layout}}
            ).model_dump(exclude_unset=True)
            bindings.update(delta)
            stages.append(deepcopy(board))
        result["BFS" if strategy == "breadth_first" else "DFS"] = stages
    return result


@pytest.mark.parametrize("name", ["Binary search array", "BFS", "DFS"])
def test_polished_diagrams_stay_bounded_readable_and_fixed(name):
    stages = scenes()[name]
    geometry = {}
    for board in stages:
        for obj in board["objects"]:
            data = obj["data"]
            box = data_bounds(data)
            assert min(box[:2]) >= 0
            assert box[0] + box[2] <= 1200 and box[1] + box[3] <= 800
            if data["kind"] == "text":
                assert text_height(data["text"], data["width"], data["fontSize"]) <= data["height"]
            current = {
                key: data.get(key) for key in ("x", "y", "width", "height", "radius", "points")
            }
            assert obj["id"] not in geometry or current == geometry[obj["id"]]
            geometry[obj["id"]] = current
    if name != "Binary search array":
        nodes = [o for o in stages[0]["objects"] if o["data"]["kind"] == "circle"]
        root, left, right = nodes[:3]
        assert root["data"]["x"] == (left["data"]["x"] + right["data"]["x"]) / 2
        assert all(o["data"]["y"] < 580 for o in nodes)
        annotations = [
            o
            for o in stages[-1]["objects"]
            if (o.get("semantic") or {}).get("role", "").startswith("traversal_")
        ]
        assert all(o["data"]["y"] >= 580 for o in annotations)
        assert any(o["style"]["stroke"] == "green" for o in stages[-1]["objects"])


def test_automatic_array_placement_is_aligned_and_updates_never_move_cells():
    actions = [
        {
            "action": "ensure_node",
            "key": f"cell_{i}",
            "label": f"{i}: {i * 2}",
            "role": "array_cell",
        }
        for i in range(5)
    ]
    board, bindings, _ = apply_stage(empty_board(), {}, actions)
    shapes = [obj for obj in board["objects"] if obj["data"]["kind"] == "rectangle"]
    assert len({obj["data"]["y"] for obj in shapes}) == 1
    assert all(obj["data"]["width"] == 180 and obj["data"]["height"] == 96 for obj in shapes)
    assert [obj["data"]["x"] for obj in shapes] == [24, 248, 472, 696, 920]
    before = {obj["id"]: deepcopy(obj["data"]) for obj in shapes}
    updated, _, _ = apply_stage(
        board, bindings, [{"action": "ensure_node", "key": "cell_2", "label": "2: 4 [MID]"}]
    )
    assert all(
        obj["data"] == before[obj["id"]] for obj in updated["objects"] if obj["id"] in before
    )


if __name__ == "__main__":
    target = REPO_ROOT / ".cache" / "polish-scenes.json"
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(scenes(), ensure_ascii=False), encoding="utf-8")
    print("Exported authored test scenes to .cache/polish-scenes.json")
