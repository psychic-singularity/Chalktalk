"""Deterministic graph facts, independent of questions, providers and renderer coordinates."""

import hashlib
import json


def traversal_previews(bindings, active_ids=None):
    """Bounded calculated examples from committed bindings; these are not applied steps."""
    if active_ids is not None:
        bindings = {
            key: value
            for key, value in bindings.items()
            if all(identity in active_ids for identity in value.ids)
        }
    nodes = sorted(key for key, value in bindings.items() if value.kind == "node")
    if len(nodes) > 12 or not any(value.kind == "connection" for value in bindings.values()):
        return []
    previews = []
    for start in nodes[:6]:
        for strategy in ("breadth_first", "depth_first"):
            _, trace = traversal(bindings, start, strategy)
            previews.append({"startKey": start, "strategy": strategy, "steps": trace[:2]})
    return previews


def traversal(bindings, start, strategy):
    if strategy not in {"breadth_first", "depth_first"}:
        raise ValueError("Unsupported traversal strategy")
    nodes = sorted(key for key, value in bindings.items() if value.kind == "node")
    if start not in nodes:
        raise ValueError("Traversal start must be an ensured node")
    adjacent = {key: set() for key in nodes}
    edges = []
    for value in bindings.values():
        if value.kind == "connection" and value.endpoints:
            source, target, directed = value.endpoints
            if source in adjacent and target in adjacent:
                adjacent[source].add(target)
                if not directed:
                    adjacent[target].add(source)
                edges.append((source, target, directed))
    topology = hashlib.sha256(json.dumps([nodes, sorted(edges)]).encode()).hexdigest()[:16]
    frontier, discovered, visited, trace = [start], {start}, [], []
    while frontier:
        current, frontier = frontier[0], frontier[1:]
        visited.append(current)
        if strategy == "breadth_first":
            added = [key for key in sorted(adjacent[current]) if key not in discovered]
            discovered.update(added)
            frontier += added
        else:
            added = [key for key in sorted(adjacent[current]) if key not in visited]
            frontier = added + [key for key in frontier if key not in added]
        trace.append({"current": current, "frontier": list(frontier), "visited": list(visited)})
    return topology, trace
