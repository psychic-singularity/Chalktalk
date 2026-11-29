import json

import pytest
from pydantic import ValidationError

from app.board.reducer import empty_board, execute_commands
from app.config import REPO_ROOT
from app.schemas.board import BoardDocument, SemanticMetadata

SHARED = json.loads((REPO_ROOT / "fixtures/board/semantics.json").read_text(encoding="utf-8"))


def test_shared_semantic_fixture_roundtrip_and_replay():
    doc = execute_commands(empty_board(), SHARED["commands"])
    assert {o["id"]: o["semantic"] for o in doc["objects"]} == SHARED["expectedMetadata"]
    assert BoardDocument.model_validate_json(json.dumps(doc)).model_dump(exclude_unset=True) == doc
    assert execute_commands(doc, SHARED["commands"]) == doc
    assert [o["id"] for o in doc["objects"] if o["semantic"]["role"] == "equation"] == [
        "eq1",
        "eq2",
    ]


@pytest.mark.parametrize("metadata", SHARED["invalidMetadata"])
def test_invalid_shared_semantic_metadata(metadata):
    with pytest.raises(ValidationError):
        SemanticMetadata.model_validate(metadata)


def test_reference_pruning_and_metadata_only_update():
    doc = execute_commands(empty_board(), SHARED["commands"])
    removed = execute_commands(
        doc, [{"type": "erase_object", "commandId": "erase", "objectId": "right"}]
    )
    root = next(o for o in removed["objects"] if o["id"] == "root")
    leaf = next(o for o in removed["objects"] if o["id"] == "leaf")
    assert root["revision"] == 3
    assert root["semantic"]["relationships"] == [{"type": "parent_of", "targetId": "left"}]
    assert leaf["revision"] == 2 and leaf["semantic"]["relationships"] == []
    cleared = execute_commands(
        removed,
        [
            {
                "type": "update_object",
                "commandId": "clear-meaning",
                "objectId": "root",
                "semantic": None,
            }
        ],
    )
    after = next(o for o in cleared["objects"] if o["id"] == "root")
    assert after["semantic"] is None and after["data"] == root["data"]


@pytest.mark.parametrize("target", ["missing", "root"])
def test_invalid_reference_is_atomic(target):
    doc = execute_commands(empty_board(), SHARED["commands"])
    before = json.dumps(doc)
    with pytest.raises(ValueError):
        execute_commands(
            doc,
            [
                {
                    "type": "update_object",
                    "commandId": "bad",
                    "objectId": "root",
                    "semantic": {
                        "label": "Root",
                        "role": "node",
                        "relationships": [{"type": "parent_of", "targetId": target}],
                    },
                }
            ],
        )
    assert json.dumps(doc) == before


def test_clear_preserves_student_geometry_and_prunes_references():
    doc = execute_commands(empty_board(), SHARED["commands"])
    doc = execute_commands(
        doc,
        [
            {
                "type": "draw_circle",
                "commandId": "student",
                "id": "student",
                "author": "student",
                "data": {"kind": "circle", "x": 100, "y": 100, "radius": 20},
                "semantic": {
                    "label": "Student note",
                    "role": "annotation",
                    "relationships": [{"type": "explains", "targetId": "root"}],
                },
            }
        ],
    )
    cleared = execute_commands(
        doc, [{"type": "clear_board", "commandId": "clear", "scope": "tutor"}]
    )
    assert len(cleared["objects"]) == 1
    assert cleared["objects"][0]["semantic"]["relationships"] == []
    assert cleared["objects"][0]["revision"] == 2
    assert cleared["objects"][0]["data"] == doc["objects"][-1]["data"]
