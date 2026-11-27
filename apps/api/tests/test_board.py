import json
import math

import pytest
from pydantic import ValidationError

from app.board.expression import evaluate_expression, parse_expression, sample_function
from app.board.reducer import empty_board, execute_commands
from app.config import REPO_ROOT
from app.schemas.board import BoardDocument, batch_adapter, command_adapter

FIXTURES = REPO_ROOT / "fixtures" / "board"


def fixture(name):
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("name", ["pythagoras", "binary-search", "neural-network", "lifecycle"])
def test_shared_command_and_reducer_fixtures(name):
    commands = fixture(name)
    batch_adapter.validate_python(commands)
    document = execute_commands(empty_board(), commands)
    assert document == fixture("expected-snapshots")[name]
    assert (
        BoardDocument.model_validate_json(json.dumps(document)).model_dump(exclude_unset=True)
        == document
    )
    assert execute_commands(document, commands) == document


@pytest.mark.parametrize("command", fixture("invalid-commands"))
def test_invalid_shared_command(command):
    with pytest.raises(ValidationError):
        command_adapter.validate_python(command)


def test_atomic_failures_and_id_reuse():
    create = fixture("lifecycle")[0]
    document = execute_commands(empty_board(), [create])
    before = json.dumps(document)
    with pytest.raises(ValueError):
        execute_commands(
            document,
            [
                fixture("lifecycle")[1],
                {"type": "erase_object", "commandId": "bad", "objectId": "missing"},
            ],
        )
    assert json.dumps(document) == before
    deleted = execute_commands(
        document, [{"type": "erase_object", "commandId": "erase", "objectId": "box"}]
    )
    assert deleted["tombstones"] == ["box"]
    with pytest.raises(ValueError):
        execute_commands(deleted, [{**create, "commandId": "reuse"}])


def test_stale_revision_and_student_protection():
    document = execute_commands(empty_board(), fixture("lifecycle"))
    with pytest.raises(ValueError):
        execute_commands(
            document,
            [
                {
                    "type": "move_object",
                    "commandId": "bad",
                    "objectId": "student-work",
                    "x": 0,
                    "y": 0,
                }
            ],
        )
    assert (
        execute_commands(document, [{"type": "clear_board", "commandId": "all", "scope": "all"}])[
            "objects"
        ]
        == []
    )
    document = execute_commands(empty_board(), fixture("lifecycle")[:1])
    with pytest.raises(ValueError):
        execute_commands(
            document,
            [
                {
                    "type": "move_object",
                    "commandId": "stale",
                    "objectId": "box",
                    "x": 0,
                    "y": 0,
                    "expectedRevision": 2,
                }
            ],
        )


@pytest.mark.parametrize(
    "source,x,result", [("-x^2", 3, -9), ("2^3^2", 0, 512), ("sin(pi/2)", 0, 1), ("1+2*3", 0, 7)]
)
def test_restricted_math(source, x, result):
    assert evaluate_expression(parse_expression(source), x) == pytest.approx(result)


@pytest.mark.parametrize(
    "source",
    ["globalThis.alert(1)", "constructor(x)", "x=1", "x;1", "x[0]", "x**2", "2x", "sin(x,1)"],
)
def test_reject_unsafe_math(source):
    with pytest.raises(ValueError):
        parse_expression(source)


def test_graph_samples_break_at_poles():
    assert math.isnan(evaluate_expression(parse_expression("1/(1/0)"), 0))
    runs = sample_function(
        {
            "expression": "1/x",
            "x": 0,
            "y": 0,
            "width": 500,
            "height": 300,
            "xMin": -2,
            "xMax": 2,
            "yMin": -5,
            "yMax": 5,
        }
    )
    assert len(runs) == 2
    assert all(math.isfinite(p["y"]) and 0 <= p["y"] <= 300 for run in runs for p in run)


def test_shared_layout_metadata_lifecycle():
    shared = fixture("layout-metadata")
    document = execute_commands(empty_board(), shared["commands"])
    document["layout"] = shared["layout"]
    assert BoardDocument.model_validate_json(json.dumps(document)).layout is not None
    result = execute_commands(
        document, [{"type": "erase_object", "commandId": "erase", "objectId": "box"}]
    )
    assert result["layout"] == shared["afterErase"]
    assert [o["id"] for o in result["objects"]] == ["label", "circle", "link"]


@pytest.mark.parametrize("layout", fixture("layout-metadata")["invalidLayouts"])
def test_shared_invalid_layout_metadata(layout):
    shared = fixture("layout-metadata")
    document = execute_commands(empty_board(), shared["commands"])
    with pytest.raises(ValidationError):
        BoardDocument.model_validate({**document, "layout": layout})
