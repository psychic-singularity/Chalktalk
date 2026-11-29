"""Provider-only teaching intents. The browser still receives canonical DrawingCommands."""

from typing import Annotated, Literal

from pydantic import Field, TypeAdapter

from app.schemas.board import Identifier, StrictModel

ReferenceKey = Annotated[str, Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$")]


class Placement(StrictModel):
    row: Annotated[int, Field(ge=0, le=5)]
    column: Annotated[int, Field(ge=0, le=4)]


class EnsureNode(StrictModel):
    action: Literal["ensure_node"]
    key: Identifier
    label: Annotated[str, Field(min_length=1, max_length=26)]
    shape: Literal["box", "circle", "triangle", "right_triangle", "diamond"] | None = None
    role: Annotated[str, Field(pattern=r"^[a-z][a-z0-9_-]{0,47}$")] = "concept_node"
    placement: Placement | None = None


class EnsureText(StrictModel):
    action: Literal["ensure_text"]
    key: Identifier
    text: Annotated[str, Field(min_length=1, max_length=64)]


class EnsureEquation(StrictModel):
    action: Literal["ensure_equation"]
    key: Identifier
    latex: Annotated[str, Field(min_length=1, max_length=160)]


class EnsurePlot(StrictModel):
    action: Literal["ensure_plot"]
    key: Identifier
    expression: Annotated[str, Field(min_length=1, max_length=200)]
    xMin: Annotated[float, Field(ge=-1000, le=1000)]
    xMax: Annotated[float, Field(ge=-1000, le=1000)]
    yMin: Annotated[float, Field(ge=-1000, le=1000)]
    yMax: Annotated[float, Field(ge=-1000, le=1000)]


class Connect(StrictModel):
    action: Literal["connect"]
    key: Identifier
    fromKey: ReferenceKey | None = Field(
        default=None,
        description="Required for a new connection; omit when reusing an existing key.",
    )
    toKey: ReferenceKey | None = Field(
        default=None,
        description="Required for a new connection; omit when reusing an existing key.",
    )
    directed: bool | None = Field(
        default=None,
        description="Omit to preserve existing direction. New edges default to directed.",
    )


class Highlight(StrictModel):
    action: Literal["highlight"]
    key: ReferenceKey
    active: bool = True


class TraverseGraph(StrictModel):
    action: Literal["traverse_graph"]
    key: Identifier
    startKey: ReferenceKey
    strategy: Literal["breadth_first", "depth_first"]
    step: Annotated[int, Field(ge=0, le=99)]


VisualAction = Annotated[
    EnsureNode | EnsureText | EnsureEquation | EnsurePlot | Connect | Highlight | TraverseGraph,
    Field(discriminator="action"),
]
VisualActions = Annotated[list[VisualAction], Field(max_length=8)]
visual_actions_adapter = TypeAdapter(VisualActions)


class VisualBatch(StrictModel):
    visualActions: VisualActions
