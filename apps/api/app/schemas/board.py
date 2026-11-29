"""Canonical M1 models. No HTTP board/session APIs are introduced by this milestone."""

import json
import math
import re
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, TypeAdapter, model_validator

from app.board.expression import parse_expression


def normalize_integer(value):
    # JSON numbers such as 3.0 are also integers in JavaScript/Zod.
    if isinstance(value, float) and math.isfinite(value) and value.is_integer():
        return int(value)
    return value


Integer = Annotated[int, BeforeValidator(normalize_integer)]

Identifier = Annotated[str, Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$")]
X = Annotated[float, Field(ge=0, le=1200)]
Y = Annotated[float, Field(ge=0, le=800)]
Width = Annotated[float, Field(gt=0, le=1200)]
Height = Annotated[float, Field(gt=0, le=800)]
FontSize = Literal[20, 28, 36, 48]
Color = Literal["ink", "blue", "red", "green", "purple", "amber"]
MACROS = set(
    (
        "frac sqrt sin cos tan log ln exp pi theta alpha beta gamma Delta delta sum int infty "
        "cdot times div pm le ge neq approx left right text mathrm mathbf underbrace overbrace "
        "vec hat bar quad qquad langle rangle"
    ).split()
)


def validate_latex(source: str) -> bool:
    if not 1 <= len(source.encode("utf-16-le")) // 2 <= 1000 or re.search(r"[<>\x00-\x1f]", source):
        return False
    commands = re.findall(r"\\(?:[A-Za-z]+|.)", source)
    if not all(c[1:] in MACROS or re.fullmatch(r"\\[{} ,;!|]", c) for c in commands):
        return False
    depth = 0
    for char in re.sub(r"\\[{}]", "", source):
        if char == "{":
            depth += 1
        if char == "}":
            depth -= 1
        if not 0 <= depth <= 20:
            return False
    return depth == 0


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


def strip_label(value):
    return value.strip() if isinstance(value, str) else value


class SemanticRelationship(StrictModel):
    type: Literal["parent_of", "child_of", "part_of", "labels", "connects_to", "explains"]
    targetId: Identifier


class SemanticMetadata(StrictModel):
    label: Annotated[str, BeforeValidator(strip_label), Field(min_length=1, max_length=160)]
    role: Annotated[str, Field(pattern=r"^[a-z][a-z0-9_-]{0,47}$")]
    relationships: Annotated[list[SemanticRelationship], Field(max_length=16)] = []

    @model_validator(mode="after")
    def unique_relationships(self):
        if not re.fullmatch(r"[a-z][a-z0-9_-]{0,47}", self.role):
            raise ValueError("Role must be a lowercase ASCII slug")
        keys = [(r.type, r.targetId) for r in self.relationships]
        if len(keys) != len(set(keys)):
            raise ValueError("Semantic relationships must be unique")
        return self


class Style(StrictModel):
    stroke: Color
    fill: Literal["none", "ink", "blue", "red", "green", "purple", "amber"]
    strokeWidth: Literal[2, 3, 4, 6]


class Point(StrictModel):
    x: X
    y: Y


def data_bounds(data: dict):
    kind = data["kind"]
    if kind == "circle":
        r = data["radius"]
        return data["x"] - r, data["y"] - r, 2 * r, 2 * r
    if kind in ("line", "arrow"):
        return (
            min(data["x1"], data["x2"]),
            min(data["y1"], data["y2"]),
            abs(data["x2"] - data["x1"]),
            abs(data["y2"] - data["y1"]),
        )
    if kind == "polygon":
        xs, ys = [p["x"] for p in data["points"]], [p["y"] for p in data["points"]]
        return min(xs), min(ys), max(xs) - min(xs), max(ys) - min(ys)
    return data["x"], data["y"], data["width"], data["height"]


class DataModel(StrictModel):
    @model_validator(mode="after")
    def check_geometry(self):
        data = self.model_dump()
        x, y, w, h = data_bounds(data)
        if x < 0 or y < 0 or x + w > 1200 or y + h > 800:
            raise ValueError("Object must fit within 1200x800")
        if data["kind"] == "equation" and not validate_latex(data["latex"]):
            raise ValueError("Invalid or unsupported equation")
        if data["kind"] == "text" and len(data["text"].encode("utf-16-le")) // 2 > 500:
            raise ValueError("Text exceeds 500 UTF-16 units")
        if data["kind"] == "function":
            if data["xMin"] >= data["xMax"] or data["yMin"] >= data["yMax"]:
                raise ValueError("Plot ranges must increase")
            parse_expression(data["expression"])
        return self


class Rectangle(DataModel):
    kind: Literal["rectangle"]
    x: X
    y: Y
    width: Width
    height: Height


class Circle(DataModel):
    kind: Literal["circle"]
    x: X
    y: Y
    radius: Annotated[float, Field(gt=0, le=400)]


class Line(DataModel):
    kind: Literal["line"]
    x1: X
    y1: Y
    x2: X
    y2: Y


class Arrow(Line):
    kind: Literal["arrow"]


class Polygon(DataModel):
    kind: Literal["polygon"]
    points: Annotated[list[Point], Field(min_length=3, max_length=64)]


class Text(Rectangle):
    kind: Literal["text"]
    text: Annotated[str, Field(min_length=1, max_length=500)]
    fontSize: FontSize


class Equation(Rectangle):
    kind: Literal["equation"]
    latex: Annotated[str, Field(min_length=1, max_length=1000)]
    fontSize: FontSize


class FunctionPlot(Rectangle):
    kind: Literal["function"]
    expression: Annotated[str, Field(min_length=1, max_length=200)]
    xMin: Annotated[float, Field(ge=-1000, le=1000)]
    xMax: Annotated[float, Field(ge=-1000, le=1000)]
    yMin: Annotated[float, Field(ge=-1000, le=1000)]
    yMax: Annotated[float, Field(ge=-1000, le=1000)]


BoardData = Annotated[
    Rectangle | Circle | Line | Arrow | Polygon | Text | Equation | FunctionPlot,
    Field(discriminator="kind"),
]


class BoardObject(StrictModel):
    id: Identifier
    author: Literal["tutor", "student"]
    sourceTurnId: Identifier | None
    revision: Annotated[Integer, Field(ge=1)]
    highlighted: bool
    style: Style
    data: BoardData
    semantic: SemanticMetadata | None = None


class CommandBase(StrictModel):
    commandId: Identifier


class CreateBase(CommandBase):
    id: Identifier | None = None
    style: Style | None = None
    author: Literal["tutor", "student"] | None = None
    sourceTurnId: Identifier | None = None
    durationMs: Annotated[Integer, Field(ge=0, le=4000)] | None = None
    semantic: SemanticMetadata | None = None


class DrawRectangle(CreateBase):
    type: Literal["draw_rectangle"]
    data: Rectangle


class DrawCircle(CreateBase):
    type: Literal["draw_circle"]
    data: Circle


class DrawLine(CreateBase):
    type: Literal["draw_line"]
    data: Line


class DrawArrow(CreateBase):
    type: Literal["draw_arrow"]
    data: Arrow


class DrawPolygon(CreateBase):
    type: Literal["draw_polygon"]
    data: Polygon


class WriteText(CreateBase):
    type: Literal["write_text"]
    data: Text


class WriteEquation(CreateBase):
    type: Literal["write_equation"]
    data: Equation


class PlotFunction(CreateBase):
    type: Literal["plot_function"]
    data: FunctionPlot


class ExistingBase(CommandBase):
    objectId: Identifier
    expectedRevision: Annotated[Integer, Field(ge=1)] | None = None


class HighlightObject(ExistingBase):
    type: Literal["highlight_object"]
    active: bool


class MoveObject(ExistingBase):
    type: Literal["move_object"]
    x: X
    y: Y


class UpdateObject(ExistingBase):
    type: Literal["update_object"]
    data: BoardData | None = None
    style: Style | None = None
    semantic: SemanticMetadata | None = None

    @model_validator(mode="after")
    def has_update(self):
        if self.data is None and self.style is None and "semantic" not in self.model_fields_set:
            raise ValueError("Update needs data, style or an explicit semantic value")
        return self


class EraseObject(ExistingBase):
    type: Literal["erase_object"]


class ClearBoard(CommandBase):
    type: Literal["clear_board"]
    scope: Literal["tutor", "all"]


DrawingCommand = Annotated[
    DrawRectangle
    | DrawCircle
    | DrawLine
    | DrawArrow
    | DrawPolygon
    | WriteText
    | WriteEquation
    | PlotFunction
    | HighlightObject
    | MoveObject
    | UpdateObject
    | EraseObject
    | ClearBoard,
    Field(discriminator="type"),
]
command_adapter = TypeAdapter(DrawingCommand)
batch_adapter = TypeAdapter(Annotated[list[DrawingCommand], Field(min_length=1, max_length=200)])


class LayoutGroup(StrictModel):
    id: Identifier
    objectIds: Annotated[list[Identifier], Field(min_length=1, max_length=200)]


class LayoutLabel(StrictModel):
    labelId: Identifier
    containerId: Identifier


PortSide = Literal["auto", "left", "right", "top", "bottom"]


class LayoutConnector(StrictModel):
    objectId: Identifier
    fromId: Identifier
    toId: Identifier
    labelId: Identifier | None = None
    fromSide: PortSide
    toSide: PortSide
    gap: Annotated[float, Field(ge=0, le=100)]
    labelGap: Annotated[float, Field(ge=0, le=100)]


class AllowedOverlap(StrictModel):
    a: Identifier
    b: Identifier
    reason: Annotated[str, Field(min_length=1, max_length=160)]

    @model_validator(mode="after")
    def nonempty_reason(self):
        self.reason = self.reason.strip()
        if not self.reason:
            raise ValueError("Overlap reason cannot be blank")
        return self


class LayoutMetadata(StrictModel):
    groups: Annotated[list[LayoutGroup], Field(max_length=100)]
    labels: Annotated[list[LayoutLabel], Field(max_length=200)]
    connectors: Annotated[list[LayoutConnector], Field(max_length=200)]
    allowedOverlaps: Annotated[list[AllowedOverlap], Field(max_length=400)]

    def check_references(self, objects):
        kinds = {o.id: o.data.kind for o in objects}
        group_ids, members, labels, edges, pairs = set(), set(), set(), set(), set()
        for group in self.groups:
            if group.id in group_ids or group.id in kinds:
                raise ValueError("Group IDs must be unique and distinct from object IDs")
            group_ids.add(group.id)
            for key in group.objectIds:
                if key not in kinds or key in members:
                    raise ValueError("Group members must exist and belong to only one flat group")
                members.add(key)
        for label in self.labels:
            if (
                kinds.get(label.labelId) not in ("text", "equation")
                or label.containerId not in kinds
                or kinds[label.containerId] in ("text", "equation", "line", "arrow")
                or label.labelId in labels
            ):
                raise ValueError("Invalid label/container references")
            labels.add(label.labelId)
        for edge in self.connectors:
            if (
                kinds.get(edge.objectId) not in ("line", "arrow")
                or len({edge.objectId, edge.fromId, edge.toId}) != 3
                or any(
                    key not in kinds or kinds[key] in ("text", "equation", "line", "arrow")
                    for key in (edge.fromId, edge.toId)
                )
                or edge.objectId in edges
            ):
                raise ValueError("Invalid connector references")
            if edge.labelId is not None and kinds.get(edge.labelId) not in ("text", "equation"):
                raise ValueError("Invalid connector label")
            edges.add(edge.objectId)
        for pair in self.allowedOverlaps:
            key = tuple(sorted((pair.a, pair.b)))
            if pair.a not in kinds or pair.b not in kinds or pair.a == pair.b or key in pairs:
                raise ValueError("Invalid intentional-overlap references")
            pairs.add(key)


class BoardDocument(StrictModel):
    protocolVersion: Literal["1.0"]
    revision: Annotated[Integer, Field(ge=0)]
    objects: Annotated[list[BoardObject], Field(max_length=200)]
    tombstones: Annotated[list[Identifier], Field(max_length=1000)]
    appliedCommands: Annotated[list[DrawingCommand], Field(max_length=2000)]
    layout: LayoutMetadata | None = None

    @model_validator(mode="after")
    def check_consistency(self):
        active_ids = {o.id for o in self.objects}
        for obj in self.objects:
            for relation in obj.semantic.relationships if obj.semantic else []:
                if relation.targetId not in active_ids or relation.targetId == obj.id:
                    raise ValueError(
                        "Semantic relationships must reference a different active object"
                    )
        if self.layout is not None:
            self.layout.check_references(self.objects)
        ids = [o.id for o in self.objects] + self.tombstones
        if len(set(ids)) != len(ids):
            raise ValueError("IDs must be unique and disjoint")
        command_ids = [c.commandId for c in self.appliedCommands]
        if len(set(command_ids)) != len(command_ids):
            raise ValueError("Command IDs must be unique")
        if self.revision != len(command_ids) or any(
            o.revision > self.revision for o in self.objects
        ):
            raise ValueError("Snapshot revisions are inconsistent")
        if (
            len(
                json.dumps(
                    self.model_dump(exclude_unset=True), ensure_ascii=False, separators=(",", ":")
                ).encode()
            )
            > 1048576
        ):
            raise ValueError("Snapshot exceeds 1 MiB")
        return self
