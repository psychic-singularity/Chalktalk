"""Reviewed authored intents compiled into a shared Python/browser contract fixture."""

import itertools
import json
import os
from unittest.mock import patch
from uuid import NAMESPACE_URL, uuid5

from app.board.reducer import empty_board, execute_commands
from app.config import REPO_ROOT
from app.schemas.board import BoardDocument
from app.services.visual_compiler import VisualCompiler


def test_shared_compiled_fixture_matches_authored_intents():
    source = json.loads((REPO_ROOT / "fixtures/visual-actions.json").read_text())
    output = {"provenance": source["provenance"], "cases": []}
    for case in source["cases"]:
        counter = itertools.count()

        def identity(case_id=case["id"], identities=counter):
            return uuid5(NAMESPACE_URL, f"chalktalk-visual-fixture-{case_id}-{next(identities)}")

        board, bindings, stages = empty_board(), {}, []
        with patch("app.services.visual_compiler.uuid4", side_effect=identity):
            for actions in case["stages"]:
                compiler = VisualCompiler(board, bindings, "fixture-" + case["id"])
                commands, layout, delta = compiler.compile(actions)
                board = execute_commands(board, commands)
                if any(layout.values()):
                    previous = board.get("layout") or {key: [] for key in layout}
                    board = BoardDocument.model_validate(
                        {**board, "layout": {key: previous[key] + layout[key] for key in layout}}
                    ).model_dump(exclude_unset=True)
                bindings.update(delta)
                stages.append({"commands": commands, "board": board})
        output["cases"].append({"id": case["id"], "stages": stages})
    path = REPO_ROOT / "fixtures/visual-compiled.json"
    if os.getenv("UPDATE_VISUAL_FIXTURES") == "1":
        path.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    assert json.loads(path.read_text(encoding="utf-8")) == output
