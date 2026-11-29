"""Bounded introductory traversal graphs; no renderer coordinates or code."""

from typing import Annotated, Literal

from pydantic import Field, model_validator

from app.schemas.board import StrictModel

GraphId = Annotated[str, Field(pattern=r"^[A-Za-z][A-Za-z0-9_-]{0,23}$")]


class GraphNode(StrictModel):
    id: GraphId
    label: Annotated[str, Field(min_length=1, max_length=5)]


class GraphEdge(StrictModel):
    id: GraphId
    source: GraphId
    target: GraphId


class SemanticGraph(StrictModel):
    graphId: GraphId
    nodes: Annotated[list[GraphNode], Field(min_length=3, max_length=5)]
    edges: Annotated[list[GraphEdge], Field(min_length=2, max_length=6)]
    directed: bool
    layout: Literal["layered", "grid"] = "layered"
    startNodeId: GraphId
    strategy: Literal["breadth_first", "depth_first"]

    @model_validator(mode="after")
    def topology(self):
        nodes = {node.id for node in self.nodes}
        if len(nodes) != len(self.nodes) or len({edge.id for edge in self.edges}) != len(
            self.edges
        ):
            raise ValueError("Graph node and edge IDs must be unique")
        if self.startNodeId not in nodes:
            raise ValueError("Graph start must reference a defined node")
        adjacent = {key: set() for key in nodes}
        pairs = set()
        for edge in self.edges:
            if edge.source not in nodes or edge.target not in nodes or edge.source == edge.target:
                raise ValueError("Edges must connect two distinct defined nodes")
            pair = (
                (edge.source, edge.target)
                if self.directed
                else tuple(sorted((edge.source, edge.target)))
            )
            if pair in pairs:
                raise ValueError("Duplicate graph edge")
            pairs.add(pair)
            adjacent[edge.source].add(edge.target)
            if not self.directed:
                adjacent[edge.target].add(edge.source)
        seen, pending = set(), [self.startNodeId]
        while pending:
            node = pending.pop()
            if node not in seen:
                seen.add(node)
                pending.extend(adjacent[node] - seen)
        if seen != nodes:
            raise ValueError("Introductory traversal graphs must be reachable from the start")
        return self
