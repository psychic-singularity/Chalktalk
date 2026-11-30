import asyncio
import json
from copy import deepcopy
from uuid import uuid4

import pytest

from app.board.reducer import empty_board, execute_commands
from app.config import REPO_ROOT, Settings
from app.providers.openrouter import OpenRouterPlanner
from app.schemas.board import BoardDocument
from app.schemas.teaching import CreateSession, Delivery, Question
from app.services.graph_facts import traversal, traversal_previews
from app.services.teaching import SessionError, TeachingService
from app.services.teaching_quality import TeachingValidationError
from app.services.text_layout import text_height
from app.services.visual_compiler import VisualCompiler, catalog

CASES = json.loads((REPO_ROOT / "fixtures/visual-actions.json").read_text())["cases"]


@pytest.mark.parametrize("shape", ["box", "circle", "triangle", "right_triangle", "diamond"])
@pytest.mark.parametrize("label", ["Start", "Visit", "Queue", "आरंभ", "A😀B"])
def test_node_label_is_not_clipped_on_creation_or_update(shape, label):
    board, bindings, _ = apply_stage(
        empty_board(),
        {},
        [{"action": "ensure_node", "key": "node", "label": label, "shape": shape}],
    )
    for text in (label, "Visit"):
        board, bindings, _ = apply_stage(
            board, bindings, [{"action": "ensure_node", "key": "node", "label": text}]
        )
        data = next(o["data"] for o in board["objects"] if o["id"] == bindings["node"].ids[1])
        assert text_height(text, data["width"], data["fontSize"]) <= data["height"]


def test_label_overflow_returns_repairable_error_instead_of_clipping():
    with pytest.raises(TeachingValidationError, match="visual_label_too_long"):
        apply_stage(
            empty_board(),
            {},
            [{"action": "ensure_node", "key": "long", "label": "abcdefghijklmnopqrstuvwxyz"}],
        )


def apply_stage(board, bindings, actions, lesson="lesson"):
    compiler = VisualCompiler(board, bindings, lesson)
    commands, layout, delta = compiler.compile(actions)
    document = execute_commands(board, commands) if commands else deepcopy(board)
    if any(layout.values()):
        previous = document.get("layout") or {key: [] for key in layout}
        document = BoardDocument.model_validate(
            {**document, "layout": {key: previous[key] + layout[key] for key in layout}}
        ).model_dump(exclude_unset=True)
    return document, {**bindings, **delta}, commands


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["id"])
def test_generic_ensures_update_existing_objects_without_repositioning(case):
    board, bindings, first_ids = empty_board(), {}, {}
    for index, actions in enumerate(case["stages"]):
        before = deepcopy(board)
        board, bindings, _ = apply_stage(board, bindings, actions)
        assert len(board["objects"]) == case["objectCounts"][index]
        for key, identities in first_ids.items():
            assert bindings[key].ids == identities
            for identity in identities:
                old = next(o for o in before["objects"] if o["id"] == identity)
                current = next(o for o in board["objects"] if o["id"] == identity)
                for coordinate in ("x", "y", "width", "height", "radius", "points"):
                    assert current["data"].get(coordinate) == old["data"].get(coordinate)
        first_ids.update({key: value.ids for key, value in bindings.items()})


@pytest.mark.parametrize("case", CASES, ids=lambda case: case["id"])
def test_real_provider_service_only_commits_bindings_after_delivery(case):
    async def run():
        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="test")
        calls = []

        def transport(payload):
            context = json.loads(
                payload["messages"][1]["content"].split("Teaching context JSON:\n")[1]
            )
            index = context["segmentIndex"]
            calls.append(payload)
            assert "visualBindings" not in context["summary"]
            if index:
                assert context["summary"]["visualCatalog"]
            return json.dumps(
                {
                    "narration": "Let's inspect this step.",
                    "visualActions": case["stages"][index],
                    "teaching": {
                        "conceptId": f"step-{index}",
                        "prerequisiteConceptIds": [f"step-{i}" for i in range(index)],
                        "visualPurpose": "Let's inspect this step.",
                    },
                    "continuation": "complete" if index == len(case["stages"]) - 1 else "continue",
                }
            )

        service = TeachingService(settings, OpenRouterPlanner(settings, transport))
        session = await service.create(CreateSession(requestId=str(uuid4()), language="en"))
        record = service.get(session["id"])
        turn = await service.question(
            record.id, Question(requestId=str(uuid4()), baseRevision=0, question=case["question"])
        )
        for index in range(len(case["stages"])):
            before, prior_bindings = deepcopy(record.board), deepcopy(record.visual_keys)
            await asyncio.gather(*list(service.tasks))
            view = service.turn_view(record, turn["turnId"])
            assert view["error"] is None, view["error"]
            assert record.board == before and record.visual_keys == prior_bindings
            delivered = await service.deliver(
                record.id,
                Delivery(
                    requestId=str(uuid4()),
                    baseRevision=record.board["revision"],
                    turnId=turn["turnId"],
                    epoch=record.epoch,
                    segmentIndex=index,
                ),
            )
            assert len(delivered["board"]["objects"]) == case["objectCounts"][index]
            keys = record.visual_keys[delivered["lesson"]["lessonId"]]
            active = {o["id"] for o in record.board["objects"]}
            assert all(set(b.ids).issubset(active) for b in keys.values())
            assert all(
                not identity.startswith("visual-") for b in keys.values() for identity in b.ids
            )
        assert len(calls) == len(case["stages"])
        await service.close()

    asyncio.run(run())


@pytest.mark.parametrize(
    "failure", ["unknown", "conflict", "deleted", "expression", "collision", "mixed"]
)
def test_invalid_intents_leave_committed_scene_and_bindings_untouched(failure):
    board, bindings, _ = apply_stage(
        empty_board(), {}, [{"action": "ensure_node", "key": "a", "label": "A"}]
    )
    if failure == "unknown":
        actions = [{"action": "highlight", "key": "missing"}]
    elif failure == "conflict":
        actions = [{"action": "ensure_text", "key": "a", "text": "Different kind"}]
    elif failure == "deleted":
        board = execute_commands(
            board,
            [{"type": "erase_object", "commandId": "delete", "objectId": bindings["a"].ids[0]}],
        )
        actions = [{"action": "ensure_node", "key": "a", "label": "A"}]
    elif failure == "expression":
        actions = [
            {
                "action": "ensure_plot",
                "key": "bad",
                "expression": "__import__('os')",
                "xMin": -1,
                "xMax": 1,
                "yMin": 0,
                "yMax": 1,
            }
        ]
    elif failure == "collision":
        actions = [
            {
                "action": "ensure_node",
                "key": "b",
                "label": "B",
                "placement": {"row": 0, "column": 0},
            }
        ]
    else:
        actions = [{"action": "run_code", "code": "PRIVATE"}]
    before, previous = deepcopy(board), deepcopy(bindings)
    with pytest.raises(ValueError):
        VisualCompiler(board, bindings, "lesson").compile(actions)
    assert board == before and bindings == previous


def test_same_display_label_does_not_merge_distinct_keys_and_lesson_namespaces():
    board, bindings, _ = apply_stage(
        empty_board(),
        {},
        [
            {"action": "ensure_node", "key": "example-one", "label": "A"},
            {"action": "ensure_node", "key": "example-two", "label": "A"},
        ],
    )
    assert bindings["example-one"].ids != bindings["example-two"].ids
    other, other_bindings, _ = apply_stage(
        board, {}, [{"action": "ensure_node", "key": "example-one", "label": "A"}], "another-lesson"
    )
    assert len(other["objects"]) == 6
    assert other_bindings["example-one"].ids != bindings["example-one"].ids


def test_catalog_reports_deleted_keys_and_protects_unregistered_student_work():
    board, bindings, _ = apply_stage(
        empty_board(), {}, [{"action": "ensure_node", "key": "a", "label": "A"}]
    )
    board["objects"][0]["author"] = "student"
    foreign_key = "existing_" + board["objects"][0]["id"]
    assert foreign_key in {entry["key"] for entry in catalog(board, {})}
    compiler = VisualCompiler(board, {}, "lesson")
    commands, _, _ = compiler.compile([{"action": "highlight", "key": foreign_key}])
    assert commands[0]["type"] == "highlight_object"
    with pytest.raises(TeachingValidationError):
        VisualCompiler(board, {}, "lesson").compile(
            [{"action": "ensure_node", "key": foreign_key, "label": "A"}]
        )
    board["objects"] = []
    assert catalog(board, bindings)[0]["deleted"]


@pytest.mark.parametrize(
    "strategy,order",
    [
        ("breadth_first", ["a", "b", "c", "d"]),
        ("depth_first", ["a", "b", "d", "c"]),
    ],
)
def test_graph_facts_ground_each_step_and_reuse_frontier_visuals(strategy, order):
    nodes = [
        {
            "action": "ensure_node",
            "key": key,
            "label": key.upper(),
            "placement": {"row": row, "column": column},
        }
        for key, row, column in [("a", 0, 0), ("b", 1, 0), ("c", 0, 1), ("d", 1, 1)]
    ]
    edges = [
        {"action": "connect", "key": f"{one}-{two}", "fromKey": one, "toKey": two}
        for one, two in [("a", "b"), ("a", "c"), ("b", "d"), ("c", "d")]
    ]
    board, bindings, _ = apply_stage(empty_board(), {}, nodes + edges)
    _, trace = traversal(bindings, "a", strategy)
    assert [step["current"] for step in trace] == order
    identities = None
    for index, expected in enumerate(trace):
        board, bindings, _ = apply_stage(
            board,
            bindings,
            [
                {
                    "action": "traverse_graph",
                    "key": "walk",
                    "startKey": "a",
                    "strategy": strategy,
                    "step": index,
                }
            ],
        )
        binding = bindings["walk"]
        assert binding.computation["current"] == expected["current"]
        assert binding.computation["frontier"] == expected["frontier"]
        assert binding.computation["visited"] == expected["visited"]
        assert identities is None or binding.ids == identities
        identities = binding.ids
    assert not bindings["walk"].computation["frontier"]
    assert len(board["objects"]) == 14
    with pytest.raises(TeachingValidationError):
        VisualCompiler(board, bindings, "lesson").compile(
            [{"action": "ensure_text", "key": "walk", "text": "Invented state"}]
        )


def test_graph_facts_handle_cycles_and_isolated_nodes_without_revisits():
    board, bindings, _ = apply_stage(
        empty_board(),
        {},
        [
            {
                "action": "ensure_node",
                "key": "a",
                "label": "A",
                "placement": {"row": 0, "column": 0},
            },
            {
                "action": "ensure_node",
                "key": "b",
                "label": "B",
                "placement": {"row": 1, "column": 1},
            },
            {
                "action": "ensure_node",
                "key": "isolated",
                "label": "I",
                "placement": {"row": 2, "column": 2},
            },
            {"action": "connect", "key": "a-b", "fromKey": "a", "toKey": "b", "directed": False},
        ],
    )
    for strategy in ("breadth_first", "depth_first"):
        _, trace = traversal(bindings, "a", strategy)
        assert trace[-1]["visited"] == ["a", "b"]
        assert traversal(bindings, "isolated", strategy)[1][0]["visited"] == ["isolated"]
    with pytest.raises(ValueError):
        traversal(bindings, "a", "execute_code")


def test_highlighting_focuses_only_current_traversal_node_and_does_not_fake_progress():
    case = next(case for case in CASES if case["id"] == "traversal")
    board, bindings, _ = apply_stage(empty_board(), {}, case["stages"][0])
    assert not any(obj["highlighted"] for obj in board["objects"])
    assert traversal_previews(bindings)[0]["steps"][0]["current"] == "a"
    with pytest.raises(TeachingValidationError, match="traversal_step_skipped"):
        VisualCompiler(board, bindings, "lesson").compile(
            [
                {
                    "action": "traverse_graph",
                    "key": "walk",
                    "startKey": "a",
                    "strategy": "breadth_first",
                    "step": 1,
                }
            ]
        )
    for actions in case["stages"][1:3]:
        board, bindings, _ = apply_stage(board, bindings, actions)
        current = bindings["walk"].computation["current"]
        assert [obj["id"] for obj in board["objects"] if obj["highlighted"]] == [
            bindings[current].ids[0]
        ]
    _, _, commands = apply_stage(board, bindings, case["stages"][2])
    assert commands == []
    walk = next(item for item in catalog(board, bindings) if item["key"] == "walk")
    assert walk["nextFacts"]["step"] == 2 and walk["nextFacts"]["current"] == "c"


def test_repeated_ensure_is_an_actual_noop():
    actions = [{"action": "ensure_node", "key": "same", "label": "Start", "shape": "circle"}]
    board, bindings, _ = apply_stage(empty_board(), {}, actions)
    repeated, _, commands = apply_stage(board, bindings, actions)
    assert commands == [] and repeated == board


def test_repeated_explicit_slot_reports_free_space_without_moving_objects():
    # Authored reproduction of the captured eight-cell plan's repeated row-zero slots.
    actions = [
        {
            "action": "ensure_node",
            "key": f"cell_{index}",
            "label": str(index),
            "shape": "box",
            "role": "array_cell",
            "placement": {"row": 0, "column": index % 5},
        }
        for index in range(8)
    ]
    original = empty_board()
    with pytest.raises(TeachingValidationError) as error:
        VisualCompiler(original, {}, "lesson").compile(actions)
    assert error.value.code == "visual_layout_full"
    assert error.value.path == "visualActions.5"
    assert "row=0,column=0" in error.value.hint
    assert "180x96" in error.value.hint
    assert "row=1,column=0" in error.value.hint
    assert "each slot once" in error.value.hint
    assert not original["objects"]
    for index, action in enumerate(actions):
        action["placement"] = {"row": index // 5, "column": index % 5}
    board, bindings, _ = apply_stage(original, {}, actions)
    assert len(bindings) == 8 and len(board["objects"]) == 16
    committed = deepcopy(board)
    with pytest.raises(TeachingValidationError) as blocked:
        VisualCompiler(board, bindings, "lesson").compile([{**actions[0], "key": "different_cell"}])
    assert "row=2,column=0" in blocked.value.hint
    assert board == committed  # Explicit placement never silently relocates a new/old object.


@pytest.mark.parametrize("recover", [True, False])
def test_failed_compilation_does_not_reserve_keys_even_after_partial_local_work(recover):
    async def run():
        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="test")
        calls = []

        def transport(payload):
            context = json.loads(
                payload["messages"][1]["content"].split("Teaching context JSON:\n")[1]
            )
            assert not context["summary"]["visualCatalog"]
            calls.append(payload)
            actions = [{"action": "ensure_node", "key": "a", "label": "A"}]
            if not recover or len(calls) == 1:
                actions.append({"action": "highlight", "key": "missing"})
            return json.dumps(
                {
                    "narration": "Inspect the starting idea.",
                    "visualActions": actions,
                    "teaching": {
                        "conceptId": "intro",
                        "visualPurpose": "Inspect the starting idea.",
                    },
                    "isFinal": True,
                }
            )

        service = TeachingService(settings, OpenRouterPlanner(settings, transport))
        session = await service.create(CreateSession(requestId=str(uuid4())))
        record = service.get(session["id"])
        turn = await service.question(
            record.id,
            Question(requestId=str(uuid4()), baseRevision=0, question="Explain a new topic"),
        )
        await asyncio.gather(*list(service.tasks))
        view = service.turn_view(record, turn["turnId"])
        assert len(calls) == 2 and not record.visual_keys and not record.board["objects"]
        if recover:
            assert len(view["segments"]) == 1 and view["error"] is None
        else:
            assert not view["segments"] and view["error"]["code"] == "unknown_visual_key"
        await service.close()

    asyncio.run(run())


def test_connectors_reject_self_links_and_changed_endpoints():
    board, bindings, _ = apply_stage(
        empty_board(),
        {},
        [
            {
                "action": "ensure_node",
                "key": "a",
                "label": "A",
                "placement": {"row": 0, "column": 0},
            },
            {
                "action": "ensure_node",
                "key": "blocker",
                "label": "B",
                "placement": {"row": 0, "column": 1},
            },
            {
                "action": "ensure_node",
                "key": "c",
                "label": "C",
                "placement": {"row": 0, "column": 2},
            },
        ],
    )
    for source, target, code in [
        ("a", "a", "visual_connection_conflict"),
    ]:
        with pytest.raises(TeachingValidationError) as error:
            VisualCompiler(board, bindings, "lesson").compile(
                [{"action": "connect", "key": "edge", "fromKey": source, "toKey": target}]
            )
        assert error.value.code == code
    board, bindings, _ = apply_stage(
        board, bindings, [{"action": "connect", "key": "edge", "fromKey": "a", "toKey": "blocker"}]
    )
    with pytest.raises(TeachingValidationError, match="visual_key_conflict"):
        VisualCompiler(board, bindings, "lesson").compile(
            [{"action": "connect", "key": "edge", "fromKey": "blocker", "toKey": "c"}]
        )


@pytest.mark.parametrize(
    "repeat",
    [
        {"action": "connect", "key": "edge"},
        {"action": "connect", "key": "edge", "fromKey": "a", "toKey": "b"},
        {"action": "connect", "key": "edge", "fromKey": "b", "toKey": "a", "directed": False},
    ],
)
def test_existing_undirected_connections_reuse_identity_without_redeclaring_direction(repeat):
    board, bindings, _ = apply_stage(
        empty_board(),
        {},
        [
            {
                "action": "ensure_node",
                "key": "a",
                "label": "A",
                "placement": {"row": 0, "column": 0},
            },
            {
                "action": "ensure_node",
                "key": "b",
                "label": "B",
                "placement": {"row": 1, "column": 1},
            },
            {"action": "connect", "key": "edge", "fromKey": "a", "toKey": "b", "directed": False},
        ],
    )
    identity, geometry, endpoints = (
        bindings["edge"].ids,
        deepcopy(board["objects"][-1]["data"]),
        bindings["edge"].endpoints,
    )
    updated, repeated, commands = apply_stage(board, bindings, [repeat])
    assert repeated["edge"].ids == identity and repeated["edge"].endpoints == endpoints
    assert len(updated["objects"]) == len(board["objects"])
    assert updated["objects"][-1]["data"] == geometry
    assert all(command["type"] == "highlight_object" for command in commands)


@pytest.mark.parametrize(
    "directed,repeat",
    [
        (True, {"action": "connect", "key": "edge", "fromKey": "b", "toKey": "a"}),
        (False, {"action": "connect", "key": "edge", "directed": True}),
        (True, {"action": "connect", "key": "edge", "directed": False}),
    ],
)
def test_connection_inheritance_does_not_allow_real_direction_or_endpoint_changes(directed, repeat):
    board, bindings, _ = apply_stage(
        empty_board(),
        {},
        [
            {
                "action": "ensure_node",
                "key": "a",
                "label": "A",
                "placement": {"row": 0, "column": 0},
            },
            {
                "action": "ensure_node",
                "key": "b",
                "label": "B",
                "placement": {"row": 1, "column": 1},
            },
            {
                "action": "connect",
                "key": "edge",
                "fromKey": "a",
                "toKey": "b",
                "directed": directed,
            },
        ],
    )
    before = deepcopy(board), deepcopy(bindings)
    with pytest.raises(TeachingValidationError, match="visual_key_conflict") as error:
        VisualCompiler(board, bindings, "lesson").compile([repeat])
    assert "key only" in error.value.hint
    assert (board, bindings) == before


def test_new_connection_still_needs_endpoints_and_defaults_to_directed():
    board, bindings, _ = apply_stage(
        empty_board(),
        {},
        [
            {
                "action": "ensure_node",
                "key": "a",
                "label": "A",
                "placement": {"row": 0, "column": 0},
            },
            {
                "action": "ensure_node",
                "key": "b",
                "label": "B",
                "placement": {"row": 1, "column": 1},
            },
        ],
    )
    with pytest.raises(TeachingValidationError, match="missing_connection_endpoints"):
        VisualCompiler(board, bindings, "lesson").compile(
            [{"action": "connect", "key": "new-edge"}]
        )
    updated, bindings, _ = apply_stage(
        board, bindings, [{"action": "connect", "key": "edge", "fromKey": "a", "toKey": "b"}]
    )
    assert bindings["edge"].endpoints == ("a", "b", True)
    assert updated["objects"][-1]["data"]["kind"] == "arrow"
    reused, _, commands = apply_stage(updated, bindings, [{"action": "connect", "key": "edge"}])
    assert len(reused["objects"]) == len(updated["objects"])
    assert len(commands) == 1 and commands[0]["type"] == "highlight_object"


def test_full_length_legacy_ids_are_referenceable_without_mutating_student_work():
    identity = "N" * 64
    board = execute_commands(
        empty_board(),
        [
            {
                "type": "draw_circle",
                "commandId": "student-node",
                "id": identity,
                "author": "student",
                "data": {"kind": "circle", "x": 100, "y": 100, "radius": 30},
            }
        ],
    )
    key = catalog(board, {})[0]["key"]
    commands, _, _ = VisualCompiler(board, {}, "lesson").compile(
        [{"action": "highlight", "key": key}]
    )
    assert commands[0]["objectId"] == identity


def test_plain_new_topic_curve_is_not_reinterpreted_as_an_empty_scene_reference():
    from app.services.references import Clarification, resolve_reference

    assert resolve_reference("Explain a loss curve", empty_board()) is None
    with pytest.raises(Clarification):
        resolve_reference("Explain this curve", empty_board())


@pytest.mark.parametrize("invalidated", ["epoch", "expiry"])
def test_stale_delivery_cannot_commit_published_visual_bindings(invalidated):
    async def run():
        now = [1000.0]
        settings = Settings(_env_file=None, app_mode="live", openrouter_api_key="test")
        output = {
            "narration": "Inspect the idea.",
            "visualActions": [{"action": "ensure_node", "key": "idea", "label": "Idea"}],
            "teaching": {"conceptId": "intro", "visualPurpose": "Inspect the idea."},
            "continuation": "complete",
        }
        service = TeachingService(
            settings,
            OpenRouterPlanner(settings, lambda _: json.dumps(output)),
            clock=lambda: now[0],
        )
        session = await service.create(CreateSession(requestId=str(uuid4())))
        record = service.get(session["id"])
        turn = await service.question(
            record.id,
            Question(requestId=str(uuid4()), baseRevision=0, question="Explain an abstract idea"),
        )
        await asyncio.gather(*list(service.tasks))
        assert service.turn_view(record, turn["turnId"])["segments"]
        delivery = Delivery(
            requestId=str(uuid4()),
            baseRevision=0,
            turnId=turn["turnId"],
            epoch=record.epoch,
            segmentIndex=0,
        )
        if invalidated == "epoch":
            record.epoch += 1
        else:
            now[0] += 3601
            service.cleanup()
        with pytest.raises(SessionError):
            await service.deliver(record.id, delivery)
        assert not record.visual_keys and not record.board["objects"]
        await service.close()

    asyncio.run(run())
