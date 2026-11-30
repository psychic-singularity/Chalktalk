"""Graph-scoped topology/layout compiled through the existing visual action engine."""

import hashlib
import math
import re

from app.schemas.semantic_graph import SemanticGraph
from app.services.graph_facts import traversal
from app.services.teaching_quality import TeachingValidationError
from app.services.visual_compiler import VisualBinding, VisualCompiler


def graph_strategy(context):
    text = context.get("topic", "") + " " + context.get("question", "")
    if re.search(r"\b(?:bfs|breadth[- ]first)\b", text, re.I):
        return "breadth_first"
    if re.search(r"\b(?:dfs|depth[- ]first)\b", text, re.I):
        return "depth_first"
    return None


def graph_context(board, bindings):
    graphs = [value for value in bindings.values() if value.kind == "graph"]
    if not graphs:
        return None
    graph = graphs[0]
    if any(identity not in {obj["id"] for obj in board["objects"]} for identity in graph.ids):
        raise TeachingValidationError(
            "graph_changed", "The graph was edited/deleted; start a new lesson."
        )
    definition = graph.computation["definition"]
    node_keys = graph.computation["nodeKeys"]
    _, trace = traversal(bindings, node_keys[definition["startNodeId"]], definition["strategy"])
    walk = bindings.get(graph.computation["traversalKey"])
    index = walk.computation["step"] + 1 if walk else 0
    reverse = {value: key for key, value in node_keys.items()}
    frame = trace[index] if index < len(trace) else None
    return {
        "graphId": definition["graphId"],
        "definition": definition,
        "nextStep": index,
        "totalSteps": len(trace),
        "complete": frame is None,
        "nextFrame": {
            "current": reverse[frame["current"]],
            "frontier": [reverse[key] for key in frame["frontier"]],
            "visited": [reverse[key] for key in frame["visited"]],
        }
        if frame
        else None,
    }


def graph_positions(graph):
    nodes = sorted(node.id for node in graph.nodes)
    if graph.layout == "grid":
        width = math.ceil(math.sqrt(len(nodes)))
        return {key: (i // width, i % width) for i, key in enumerate(nodes)}
    adjacent = {key: set() for key in nodes}
    for edge in graph.edges:
        adjacent[edge.source].add(edge.target)
        if not graph.directed:
            adjacent[edge.target].add(edge.source)
    levels, pending = {graph.startNodeId: 0}, [graph.startNodeId]
    for key in pending:
        for neighbor in sorted(adjacent[key]):
            if neighbor not in levels:
                levels[neighbor] = levels[key] + 1
                pending.append(neighbor)
    rows = [[key for key in nodes if levels[key] == row] for row in range(max(levels.values()) + 1)]
    width = max(map(len, rows))
    return {
        key: (row, (width - len(keys)) / 2 + col)
        for row, keys in enumerate(rows)
        for col, key in enumerate(keys)
    }


def compile_graph(raw_graph, context, board, bindings):
    existing = graph_context(board, bindings)
    if raw_graph is not None:
        if existing:
            raise TeachingValidationError(
                "graph_recreated", "Reuse the existing graph; emit graph null."
            )
        graph = SemanticGraph.model_validate(raw_graph)
        prefix = hashlib.sha256(graph.graphId.encode()).hexdigest()[:10]
        node_keys = {node.id: f"node_{prefix}_{node.id}" for node in graph.nodes}
        edge_keys = {edge.id: f"edge_{prefix}_{edge.id}" for edge in graph.edges}
        positions = graph_positions(graph)
        height, width = (
            max(p[0] for p in positions.values()) + 1,
            math.ceil(max(p[1] for p in positions.values()) + 1),
        )
        last_error = None
        for dy in range(6 - height + 1):
            for dx in range(5 - width + 1):
                compiler = VisualCompiler(
                    board,
                    bindings,
                    context["lesson"]["lessonId"],
                    node_positions={
                        node_keys[key]: (24 + 224 * (column + dx), 104 + 128 * (row + dy))
                        for key, (row, column) in positions.items()
                    },
                )
                try:
                    compiler.compile(
                        [
                            {
                                "action": "ensure_node",
                                "key": node_keys[node.id],
                                "label": node.label,
                                "shape": "circle",
                                "role": "graph_vertex",
                            }
                            for node in sorted(graph.nodes, key=lambda node: node.id)
                        ]
                    )
                    compiler.compile(
                        [
                            {
                                "action": "connect",
                                "key": edge_keys[edge.id],
                                "fromKey": node_keys[edge.source],
                                "toKey": node_keys[edge.target],
                                "directed": graph.directed,
                            }
                            for edge in sorted(graph.edges, key=lambda edge: edge.id)
                        ]
                    )
                    identities = tuple(
                        identity
                        for key in [*node_keys.values(), *edge_keys.values()]
                        for identity in compiler.bindings[key].ids
                    )
                    compiler.delta["graph_" + graph.graphId] = VisualBinding(
                        "graph",
                        identities,
                        computation={
                            "definition": graph.model_dump(),
                            "nodeKeys": node_keys,
                            "edgeKeys": edge_keys,
                            "traversalKey": "traversal_" + prefix,
                        },
                    )
                    return compiler.operations, compiler.layout, compiler.delta
                except TeachingValidationError as error:
                    last_error = error
        raise last_error or TeachingValidationError(
            "graph_layout_full", "No safe graph layout fits."
        )
    if not existing:
        raise TeachingValidationError("missing_graph", "Provide a semantic graph definition first.")
    compiler = VisualCompiler(board, bindings, context["lesson"]["lessonId"])
    if not existing["complete"]:
        metadata = next(value.computation for value in bindings.values() if value.kind == "graph")
        definition = metadata["definition"]
        compiler.compile(
            [
                {
                    "action": "traverse_graph",
                    "key": metadata["traversalKey"],
                    "startKey": metadata["nodeKeys"][definition["startNodeId"]],
                    "strategy": definition["strategy"],
                    "step": existing["nextStep"],
                }
            ]
        )
    return compiler.operations, compiler.layout, compiler.delta
