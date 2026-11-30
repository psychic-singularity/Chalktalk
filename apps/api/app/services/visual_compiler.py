"""Pure, transactional teaching-intent compiler; no topic matching or provider code."""

import json
import math
from copy import deepcopy
from dataclasses import dataclass, field, replace
from uuid import uuid4

from app.board.reducer import data_bounds, execute_commands
from app.schemas.board import BoardDocument, command_adapter
from app.schemas.teaching import SegmentPlan
from app.schemas.visual_actions import Connect, Highlight, TraverseGraph, VisualBatch
from app.services.connector_routing import route_orthogonal, segment_hits_box
from app.services.graph_facts import traversal
from app.services.teaching_diagnostics import commands as diagnostic_commands
from app.services.teaching_quality import TeachingValidationError, is_contextual_doubt
from app.services.text_layout import text_height


@dataclass(frozen=True)
class VisualBinding:
    kind: str
    ids: tuple[str, ...]
    shape: str | None = None
    endpoints: tuple[str, str, bool] | None = None
    computation: dict | None = None


@dataclass
class PreparedSegment:
    plan: SegmentPlan
    board: dict
    aliases: dict[str, str] = field(default_factory=dict)
    visual_bindings: dict[str, VisualBinding] = field(default_factory=dict)

    def __iter__(self):
        return iter((self.plan, self.board))


def failure(code, hint, index=None):
    raise TeachingValidationError(
        code, hint, "visualActions" if index is None else f"visualActions.{index}"
    )


def remap_bindings(bindings, aliases):
    return {
        key: replace(value, ids=tuple(aliases.get(i, i) for i in value.ids))
        for key, value in bindings.items()
    }


def catalog(board, bindings):
    objects = {o["id"]: o for o in board["objects"]}
    live_bindings = {
        key: value
        for key, value in bindings.items()
        if all(identity in objects for identity in value.ids)
    }
    result = []
    bound = set()
    for key, binding in bindings.items():
        bound.update(binding.ids)
        primary = objects.get(binding.ids[0])
        result.append(
            {
                "key": key,
                "kind": binding.kind,
                "shape": binding.shape,
                "deleted": any(i not in objects for i in binding.ids),
                "label": (primary.get("semantic") or {}).get("label", key) if primary else key,
            }
        )
        if binding.computation and binding.kind == "traversal":
            result[-1]["facts"] = binding.computation
            facts = binding.computation
            try:
                topology, trace = traversal(live_bindings, facts["startKey"], facts["strategy"])
            except ValueError:
                topology, trace = None, []
            result[-1]["factsCurrent"] = topology == facts["topology"]
            next_step = facts["step"] + 1
            if topology == facts["topology"] and next_step < len(trace):
                result[-1]["nextFacts"] = {"step": next_step, **trace[next_step]}
        if primary:
            caption = objects.get(binding.ids[1]) if binding.kind == "node" else primary
            result[-1]["label"] = (
                (primary.get("semantic") or {}).get("label", key).split(" [", 1)[0]
            )
            if caption:
                result[-1]["content"] = {
                    name: caption["data"][name]
                    for name in ("text", "latex", "expression")
                    if name in caption["data"]
                }
            result[-1]["readOnly"] = primary["author"] == "student"
        if binding.endpoints:
            result[-1]["fromKey"], result[-1]["toKey"], result[-1]["directed"] = binding.endpoints
    for obj in board["objects"]:
        if obj["id"] not in bound:
            result.append(
                {
                    "key": "existing_" + obj["id"],
                    "kind": "existing",
                    "shape": None,
                    "deleted": False,
                    "label": (obj.get("semantic") or {}).get("label", obj["data"]["kind"]),
                }
            )
    return result


class VisualCompiler:
    def __init__(self, board, bindings, lesson_id, *, node_positions=None):
        self.board = BoardDocument.model_validate(deepcopy(board)).model_dump(exclude_unset=True)
        self.bindings = dict(bindings)
        self.lesson_id = lesson_id
        self.node_positions = node_positions or {}
        self.operations, self.delta = [], {}
        self.layout = {"groups": [], "labels": [], "connectors": [], "allowedOverlaps": []}

    def objects(self):
        return {obj["id"]: obj for obj in self.board["objects"]}

    def emit(self, operation):
        if operation["type"] == "highlight_object":
            current = self.objects()[operation["objectId"]].get("highlighted", False)
            if current == operation["active"]:
                return
        operation = {"commandId": str(uuid4()), **operation}
        capture = diagnostic_commands.get()
        if capture is not None:
            capture.append(deepcopy(operation))
        validated = command_adapter.validate_python(operation).model_dump(exclude_unset=True)
        self.board = execute_commands(self.board, [validated])
        self.operations.append(validated)
        if len(self.operations) > 30:
            failure("visual_batch_limit", "Use fewer visual actions in this segment.")

    def resolve(self, key):
        binding = self.bindings.get(key)
        if binding is None and key.startswith("existing_"):
            identity = key.removeprefix("existing_")
            if identity in self.objects():
                return VisualBinding("existing", (identity,))
        if binding is None:
            failure(
                "unknown_visual_key",
                "Use a key from summary.visualCatalog or ensure it earlier in this batch.",
            )
        if any(identity not in self.objects() for identity in binding.ids):
            failure(
                "deleted_visual_key",
                "This key was deleted. Use a fresh key; deleted IDs are never reused.",
            )
        return binding

    def writable(self, binding):
        if any(self.objects()[identity]["author"] != "tutor" for identity in binding.ids):
            failure(
                "protected_visual",
                "Student work can only be highlighted, never changed by the teacher.",
            )

    def available(self, box):
        x, y, w, h = box
        if x < 24 or y < 24 or x + w > 1176 or y + h > 776:
            return False
        for obj in self.board["objects"]:
            data = obj["data"]
            if data["kind"] in {"line", "arrow"}:
                if segment_hits_box((data["x1"], data["y1"]), (data["x2"], data["y2"]), box, 12):
                    return False
            else:
                ox, oy, ow, oh = data_bounds(data)
                if x < ox + ow + 16 and x + w > ox - 16 and y < oy + oh + 16 and y + h > oy - 16:
                    return False
        return True

    def place(
        self,
        width,
        height,
        placement=None,
        *,
        node=False,
        preferred=None,
        annotation=False,
        array=False,
    ):
        if preferred is not None:
            if self.available((*preferred, width, height)):
                return preferred
            failure(
                "visual_layout_full",
                "The planned diagram region is occupied; existing objects stay fixed.",
            )
        if placement:
            candidates = [(24 + 224 * placement.column, 24 + 128 * placement.row)]
        else:
            candidates = [(x, y) for y in range(104, 777, 16) for x in range(24, 1177, 16)]
            if annotation:
                # Prefer a separate supporting band; fall back to all actual free space.
                candidates = [(x, y) for y in (616, 696, 536) for x in (48, 456, 864)] + candidates
            if node:
                # A small spread avoids making every initial connection pass through a row.
                candidates = [
                    (24 + 224 * column, 24 + 128 * row)
                    for row, column in ((0, 0), (1, 1), (1, 0), (0, 1))
                ] + candidates
            if array:
                candidates = [
                    (24 + 224 * column, 152 + 128 * row) for row in range(5) for column in range(5)
                ] + candidates
        for x, y in candidates:
            if self.available((x, y, width, height)):
                return x, y
        if placement:
            free = [
                f"row={row},column={column}"
                for row in range(6)
                for column in range(5)
                if self.available((24 + 224 * column, 24 + 128 * row, width, height))
            ]
            failure(
                "visual_layout_full",
                f"Requested slot row={placement.row},column={placement.column} is blocked or "
                f"outside bounds for {width}x{height}. "
                + (
                    "Free logical slots for this object's dimensions: "
                    + "; ".join(free[:6])
                    + ". Use each slot once; wrap additional items to another row. "
                    if free
                    else "No logical slot fits; omit placement to try automatic allocation, "
                    "or use fewer new objects. "
                )
                + "These slots account for earlier actions in the rejected candidate, which "
                "was not applied. Existing objects will not move.",
            )
        failure(
            "visual_layout_full",
            "No safe space is available. Use a free logical placement or a fresh session; "
            "existing objects will not move.",
        )

    def semantic(self, key, description, role):
        return {"label": f"{description[:24]} [{self.lesson_id}:{key}]", "role": role}

    def create(self, kind, data, semantic):
        identity = "visual-" + str(uuid4())
        self.emit({"type": kind, "id": identity, "data": data, "semantic": semantic})
        return identity

    def update(self, identity, data):
        if self.objects()[identity]["data"] != data:
            self.emit({"type": "update_object", "objectId": identity, "data": data})

    def ensure(self, action):
        kind = action.action.removeprefix("ensure_")
        binding = (
            self.resolve(action.key)
            if action.key in self.bindings or action.key.startswith("existing_")
            else None
        )
        if binding:
            self.writable(binding)
            if binding.kind != kind:
                failure(
                    "visual_key_conflict",
                    "This key already has kind " + binding.kind + ". "
                    "Use highlight to reference it, traverse_graph for traversal state, "
                    "or the original ensure action. A different kind needs a fresh key.",
                )
        elif len(self.bindings) >= 200:
            failure("visual_key_limit", "The lesson key limit was reached. Start a fresh session.")
        if kind == "node":
            shape = action.shape or (binding.shape if binding else "box")
            if binding and shape != binding.shape:
                failure(
                    "visual_key_conflict",
                    "An existing node's shape cannot change. Use a fresh key for another shape.",
                )
            if shape != "box" and len(action.label) > 5:
                failure(
                    "visual_label_too_long",
                    "Use at most five characters inside non-box shapes; "
                    "use ensure_text for longer explanations.",
                )
            if text_height(action.label, 156 if shape == "box" else 68, 20) > (
                64 if shape == "box" else 36
            ):
                failure(
                    "visual_label_too_long",
                    "The label would be clipped. Use a shorter node label and put the "
                    "explanation in narration or a separate ensure_text action.",
                )
            if binding:
                primary = self.objects()[binding.ids[0]]["data"]
                label = {**self.objects()[binding.ids[1]]["data"], "text": action.label}
                if shape != "box":
                    cx, cy = self.center(primary)
                    label.update(
                        x=cx - 34,
                        y=cy - (12 if shape == "right_triangle" else 18),
                        width=68,
                        height=36,
                    )
                self.update(binding.ids[1], label)
                semantic = {
                    **self.objects()[binding.ids[0]]["semantic"],
                    "label": self.semantic(action.key, action.label, action.role)["label"],
                }
                if semantic != self.objects()[binding.ids[0]]["semantic"]:
                    self.emit(
                        {"type": "update_object", "objectId": binding.ids[0], "semantic": semantic}
                    )
            else:
                x, y = self.place(
                    180,
                    96,
                    action.placement,
                    node=True,
                    preferred=self.node_positions.get(action.key),
                    array=action.role == "array_cell",
                )
                if shape == "box":
                    primary = {"kind": "rectangle", "x": x, "y": y, "width": 180, "height": 96}
                elif shape == "circle":
                    primary = {"kind": "circle", "x": x + 90, "y": y + 48, "radius": 40}
                else:
                    vertices = {
                        "triangle": [(90, 0), (180, 96), (0, 96)],
                        "right_triangle": [(0, 0), (180, 96), (0, 96)],
                        "diamond": [(90, 0), (180, 48), (90, 96), (0, 48)],
                    }[shape]
                    primary = {
                        "kind": "polygon",
                        "points": [{"x": x + dx, "y": y + dy} for dx, dy in vertices],
                    }
                identity = self.create(
                    "draw_" + primary["kind"],
                    primary,
                    self.semantic(action.key, action.label, action.role),
                )
                cx, cy = self.center(primary)
                label = {
                    "kind": "text",
                    "x": cx - (78 if shape == "box" else 34),
                    "y": cy - (32 if shape == "box" else 12 if shape == "right_triangle" else 18),
                    "width": 156 if shape == "box" else 68,
                    "height": 64 if shape == "box" else 36,
                    "fontSize": 20,
                    "text": action.label,
                }
                label_id = self.create(
                    "write_text",
                    label,
                    {
                        **self.semantic(action.key, "label", "node_label"),
                        "relationships": [{"type": "labels", "targetId": identity}],
                    },
                )
                binding = VisualBinding(kind, (identity, label_id), shape)
                self.layout["groups"].append({"id": str(uuid4()), "objectIds": list(binding.ids)})
                self.layout["labels"].append({"labelId": label_id, "containerId": identity})
        else:
            data = action.model_dump(exclude={"action", "key"})
            data["kind"] = {"text": "text", "equation": "equation", "plot": "function"}[kind]
            if binding:
                original = self.objects()[binding.ids[0]]["data"]
                data = {**original, **data}
                self.update(binding.ids[0], data)
            else:
                width, height = (360, 220) if kind == "plot" else (400, 72)
                if kind == "text":
                    # Reserve enough wrapped height for any valid future 64-character update.
                    height = text_height("x" * 64, width, 20)
                x, y = self.place(width, height, annotation=kind != "plot")
                data.update(x=x, y=y, width=width, height=height)
                if kind != "plot":
                    data["fontSize"] = 20
                identity = self.create(
                    {"text": "write_text", "equation": "write_equation", "plot": "plot_function"}[
                        kind
                    ],
                    data,
                    self.semantic(action.key, action.key, kind),
                )
                binding = VisualBinding(kind, (identity,))
        self.bindings[action.key] = self.delta[action.key] = binding

    @staticmethod
    def center(data):
        if data["kind"] == "polygon":
            return tuple(
                sum(p[axis] for p in data["points"]) / len(data["points"]) for axis in ("x", "y")
            )
        x, y, w, h = data_bounds(data)
        return x + w / 2, y + h / 2

    @staticmethod
    def boundary(data, target):
        cx, cy = VisualCompiler.center(data)
        dx, dy = target[0] - cx, target[1] - cy
        length = math.hypot(dx, dy)
        if length < 1:
            failure(
                "visual_connection_conflict", "A connection needs two different node positions."
            )
        if data["kind"] == "circle":
            distance = data["radius"] / length
        elif data["kind"] == "polygon":
            hits = []
            points = data["points"]
            for one, two in zip(points, points[1:] + points[:1], strict=True):
                ex, ey = two["x"] - one["x"], two["y"] - one["y"]
                det = dx * ey - dy * ex
                if abs(det) > 1e-9:
                    rx, ry = one["x"] - cx, one["y"] - cy
                    t, u = (rx * ey - ry * ex) / det, (rx * dy - ry * dx) / det
                    if t > 0 and 0 <= u <= 1:
                        hits.append(t)
            distance = min(hits) if hits else 0
        else:
            _, _, w, h = data_bounds(data)
            distance = min(
                w / (2 * abs(dx)) if dx else math.inf, h / (2 * abs(dy)) if dy else math.inf
            )
        return cx + dx * (distance + 8 / length), cy + dy * (distance + 8 / length)

    def routed_connection(self, source, target):
        solids = [
            obj for obj in self.board["objects"] if obj["data"]["kind"] not in {"line", "arrow"}
        ]
        obstacles = []
        for obj in solids:
            x, y, w, h = data_bounds(obj["data"])
            obstacles.append((x - 12, y - 12, w + 24, h + 24))

        def ports(binding):
            data = self.objects()[binding.ids[0]]["data"]
            cx, cy = self.center(data)
            x, y, w, h = data_bounds(data)
            result = []
            for dx, dy, outer in (
                (-1, 0, (x - 32, cy)),
                (1, 0, (x + w + 32, cy)),
                (0, -1, (cx, y - 32)),
                (0, 1, (cx, y + h + 32)),
            ):
                inner = self.boundary(data, (cx + dx * 1000, cy + dy * 1000))
                if not any(
                    segment_hits_box(inner, outer, data_bounds(obj["data"]), 12)
                    for obj in solids
                    if obj["id"] not in binding.ids
                ):
                    result.append((inner, outer))
            return result

        return route_orthogonal(ports(source), ports(target), obstacles)

    def connect(self, action):
        binding = (
            self.resolve(action.key)
            if action.key in self.bindings or action.key.startswith("existing_")
            else None
        )
        reused = binding is not None
        if binding:
            self.writable(binding)
            if binding.kind != "connection" or binding.endpoints is None:
                failure(
                    "visual_key_conflict",
                    "This key is not a connection. Use its original kind or a fresh edge key.",
                )
            old_from, old_to, old_directed = binding.endpoints
            from_key = action.fromKey if action.fromKey is not None else old_from
            to_key = action.toKey if action.toKey is not None else old_to
            directed = action.directed if action.directed is not None else old_directed
            same_pair = (from_key, to_key) == (old_from, old_to)
            reversed_pair = not old_directed and (from_key, to_key) == (old_to, old_from)
            if directed != old_directed or not (same_pair or reversed_pair):
                failure(
                    "visual_key_conflict",
                    "Reuse this existing connection with connect and its key only, omitting "
                    "fromKey/toKey/directed, or highlight it. For a different edge use a fresh "
                    "key; the existing edge's endpoints/direction will not be changed.",
                )
        else:
            if action.fromKey is None or action.toKey is None:
                failure(
                    "missing_connection_endpoints",
                    "A NEW connection needs both fromKey and toKey. "
                    "Key-only connect is for an existing catalog connection.",
                )
            from_key, to_key = action.fromKey, action.toKey
            directed = action.directed if action.directed is not None else True
        source, target = self.resolve(from_key), self.resolve(to_key)
        if source.ids[0] == target.ids[0]:
            failure(
                "visual_connection_conflict",
                "Self-connections are not supported; choose two different keys.",
            )
        signature = (from_key, to_key, directed)
        if binding is None:
            one, two = (self.objects()[b.ids[0]]["data"] for b in (source, target))
            a, b = self.boundary(one, self.center(two)), self.boundary(two, self.center(one))
            excluded = set(source.ids + target.ids)
            blocked = any(
                segment_hits_box(a, b, data_bounds(obj["data"]), 12)
                for obj in self.board["objects"]
                if obj["id"] not in excluded and obj["data"]["kind"] not in {"line", "arrow"}
            )
            path = self.routed_connection(source, target) if blocked else [a, b]
            if path is None:
                failure(
                    "visual_connection_blocked",
                    "No safe connector route is available within the canvas and route budget. "
                    "Leave a corridor for the edge or use a fresh example; "
                    "existing objects stay fixed.",
                )
            identities = []
            for index, (a, b) in enumerate(zip(path, path[1:], strict=False)):
                kind = "arrow" if directed and index == len(path) - 2 else "line"
                label = action.key if len(path) == 2 else f"part {index + 1} {action.key}"
                identity = self.create(
                    "draw_" + kind,
                    {"kind": kind, "x1": a[0], "y1": a[1], "x2": b[0], "y2": b[1]},
                    {
                        **self.semantic(action.key, label, "connection"),
                        "relationships": [
                            {"type": "connects_to", "targetId": endpoint.ids[0]}
                            for endpoint in (source, target)
                        ],
                    },
                )
                identities.append(identity)
                self.layout["connectors"].append(
                    {
                        "objectId": identity,
                        "fromId": source.ids[0],
                        "toId": target.ids[0],
                        "fromSide": "auto",
                        "toSide": "auto",
                        "gap": 8,
                        "labelGap": 10,
                    }
                )
            binding = VisualBinding("connection", tuple(identities), endpoints=signature)
        self.bindings[action.key] = self.delta[action.key] = binding
        if reused:
            for identity in binding.ids:
                self.emit({"type": "highlight_object", "objectId": identity, "active": True})

    def traverse(self, action):
        if len(action.key) > 48:
            failure("visual_key_conflict", "Use a traversal key at most 48 characters long.")
        try:
            topology, trace = traversal(self.bindings, action.startKey, action.strategy)
        except ValueError:
            failure("unknown_visual_key", "Traversal startKey must be an ensured graph node.")
        if action.step >= len(trace):
            failure(
                "traversal_step_out_of_range",
                f"This graph has {len(trace)} traversal steps; choose an existing zero-based step.",
            )
        binding = self.resolve(action.key) if action.key in self.bindings else None
        previous_step = binding.computation["step"] if binding and binding.computation else -1
        if action.step > previous_step + 1:
            failure(
                "traversal_step_skipped",
                "Start a new traversal at step 0. Advance an existing traversal by one step "
                "using its catalog.nextFacts; do not skip prerequisite states.",
            )
        if binding:
            self.writable(binding)
            previous = binding.computation or {}
            if binding.kind != "traversal" or any(
                previous.get(field) != value
                for field, value in (
                    ("topology", topology),
                    ("startKey", action.startKey),
                    ("strategy", action.strategy),
                )
            ):
                failure(
                    "traversal_graph_changed",
                    "The traversal key's graph/start/strategy changed. Use a fresh traversal key.",
                )
        facts = {
            "topology": topology,
            "startKey": action.startKey,
            "strategy": action.strategy,
            "step": action.step,
            **trace[action.step],
        }
        for key in facts["visited"] + facts["frontier"]:
            self.resolve(key)
        ids = []
        for index, fact_name in enumerate(("frontier", "visited")):
            keys = facts[fact_name]
            labels = [
                self.objects()[self.bindings[key].ids[1]]["data"]["text"][:12] for key in keys[:2]
            ]
            text = fact_name.capitalize() + ": " + (", ".join(labels) if labels else "empty")
            if len(keys) > 2:
                text += f" (+{len(keys) - 2} more)"
            if binding:
                identity = binding.ids[index]
                self.update(identity, {**self.objects()[identity]["data"], "text": text})
            else:
                height = text_height("x" * 64, 400, 20)
                x, y = self.place(400, height, annotation=True)
                identity = self.create(
                    "write_text",
                    {
                        "kind": "text",
                        "x": x,
                        "y": y,
                        "width": 400,
                        "height": height,
                        "fontSize": 20,
                        "text": text,
                    },
                    self.semantic(action.key, fact_name, "traversal_" + fact_name),
                )
            ids.append(identity)
        self.bindings[action.key] = self.delta[action.key] = VisualBinding(
            "traversal", tuple(ids), computation=facts
        )
        for key in facts["visited"] + facts["frontier"]:
            identity = self.resolve(key).ids[0]
            obj = self.objects()[identity]
            color = (
                "blue" if key == facts["current"] else "green" if key in facts["visited"] else "ink"
            )
            style = {
                **obj["style"],
                "stroke": color,
                "fill": color if key in facts["visited"] else "none",
            }
            if style != obj["style"]:
                self.emit({"type": "update_object", "objectId": identity, "style": style})
        for key, value in self.bindings.items():
            if value.kind == "node" and key != facts["current"]:
                self.emit({"type": "highlight_object", "objectId": value.ids[0], "active": False})
        self.emit(
            {
                "type": "highlight_object",
                "objectId": self.resolve(facts["current"]).ids[0],
                "active": True,
            }
        )

    def compile(self, actions):
        batch = VisualBatch.model_validate({"visualActions": actions})
        for index, action in enumerate(batch.visualActions):
            try:
                if isinstance(action, Highlight):
                    binding = self.resolve(action.key)
                    for identity in (
                        binding.ids if binding.kind == "connection" else binding.ids[:1]
                    ):
                        self.emit(
                            {
                                "type": "highlight_object",
                                "objectId": identity,
                                "active": action.active,
                            }
                        )
                elif isinstance(action, Connect):
                    self.connect(action)
                elif isinstance(action, TraverseGraph):
                    self.traverse(action)
                else:
                    self.ensure(action)
            except TeachingValidationError as error:
                error.path = f"visualActions.{index}"
                raise
        return self.operations, self.layout, self.delta


def compile_actions(raw, context, *, board=None):
    try:
        data = json.loads(raw)
    except (ValueError, TypeError):
        return raw, {}
    if not isinstance(data, dict) or "visualActions" not in data:
        return raw, {}
    if "operations" in data or "cues" in data or "layout" in data:
        failure(
            "mixed_visual_protocol",
            "Emit visualActions only; the backend compiles operations, cues and layout.",
        )
    bindings = {
        key: VisualBinding(
            **{
                **value,
                "ids": tuple(value["ids"]),
                "endpoints": tuple(value["endpoints"]) if value.get("endpoints") else None,
            }
        )
        for key, value in context.get("summary", {}).get("visualBindings", {}).items()
    }
    compiler = VisualCompiler(
        board if board is not None else context["board"], bindings, context["lesson"]["lessonId"]
    )
    actions = data.pop("visualActions")
    if is_contextual_doubt(context) and (
        "graph" in data
        or (
            isinstance(actions, list)
            and any(
                action.get("action") == "traverse_graph"
                for action in actions
                if isinstance(action, dict)
            )
        )
    ):
        failure(
            "doubt_advances_lesson",
            "Answer the doubt without advancing traversal. Omit graph "
            "and traverse_graph; use existing objects or a verbal explanation.",
        )
    if "graph" in data:
        from app.services.semantic_graph import compile_graph

        if actions:
            failure("mixed_visual_protocol", "Semantic graph segments require visualActions empty.")
        data["operations"], layout, delta = compile_graph(
            data.pop("graph"), context, board if board is not None else context["board"], bindings
        )
    else:
        data["operations"], layout, delta = compiler.compile(actions)
    if data.get("continuation") in {
        "continue",
        "complete",
        "awaiting_answer",
    }:
        data["isFinal"] = data["continuation"] != "continue"
    if any(layout.values()):
        data["layout"] = layout
    return json.dumps(data, ensure_ascii=False), delta
