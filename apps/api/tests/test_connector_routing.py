"""Safe authored reproductions of connections blocked by already delivered nodes."""

from copy import deepcopy

import pytest
from test_visual_compiler import apply_stage

from app.board.reducer import empty_board
from app.services.teaching_quality import TeachingValidationError
from app.services.visual_compiler import VisualCompiler, segment_hits_box


@pytest.mark.parametrize("directed", [True, False])
def test_connection_routes_around_committed_middle_node_without_moving_anything(directed):
    nodes = [
        {
            "action": "ensure_node",
            "key": key,
            "label": key.upper(),
            "shape": "circle",
            "placement": {"row": 2, "column": column},
        }
        for column, key in enumerate(("a", "middle", "c"))
    ]
    nodes[1]["label"] = "B"
    board, bindings, _ = apply_stage(empty_board(), {}, nodes)
    before = deepcopy(board)
    result, bindings, commands = apply_stage(
        board,
        bindings,
        [{"action": "connect", "key": "edge", "fromKey": "a", "toKey": "c", "directed": directed}],
    )
    edge = bindings["edge"]
    assert len(edge.ids) > 1
    assert result["objects"][: len(before["objects"])] == before["objects"]
    assert len(commands) == len(edge.ids)
    pieces = [obj for obj in result["objects"] if obj["id"] in edge.ids]
    assert [obj["data"]["kind"] for obj in pieces] == ["line"] * (len(pieces) - 1) + [
        "arrow" if directed else "line"
    ]
    obstacle = next(obj for obj in before["objects"] if obj["id"] == bindings["middle"].ids[0])
    center = obstacle["data"]
    bounds = (center["x"] - 40, center["y"] - 40, 80, 80)
    for piece in pieces:
        data = piece["data"]
        assert not segment_hits_box((data["x1"], data["y1"]), (data["x2"], data["y2"]), bounds, 4)
    reused, new_bindings, emphasis = apply_stage(
        result, bindings, [{"action": "connect", "key": "edge"}]
    )
    assert new_bindings["edge"].ids == edge.ids
    assert len(emphasis) == len(edge.ids)
    assert all(obj["highlighted"] for obj in reused["objects"] if obj["id"] in edge.ids)


def test_fully_blocked_route_is_atomic_and_does_not_move_student_work():
    from app.board.reducer import execute_commands

    board, bindings, _ = apply_stage(
        empty_board(),
        {},
        [
            {
                "action": "ensure_node",
                "key": "a",
                "label": "A",
                "placement": {"row": 2, "column": 0},
            },
            {
                "action": "ensure_node",
                "key": "b",
                "label": "B",
                "placement": {"row": 2, "column": 4},
            },
        ],
    )
    board = execute_commands(
        board,
        [
            {
                "type": "draw_rectangle",
                "commandId": "wall",
                "id": "wall",
                "author": "student",
                "data": {"kind": "rectangle", "x": 550, "y": 0, "width": 100, "height": 800},
            }
        ],
    )
    before = deepcopy(board)
    with pytest.raises(TeachingValidationError, match="visual_connection_blocked"):
        VisualCompiler(board, bindings, "lesson").compile(
            [{"action": "connect", "key": "impossible", "fromKey": "a", "toKey": "b"}]
        )
    assert board == before and "impossible" not in bindings
