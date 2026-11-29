"""Pure reference reducer for future server replay; no session persistence/endpoints yet."""

import json
from copy import deepcopy
from uuid import uuid4

from app.schemas.board import BoardDocument, batch_adapter, data_bounds

CREATE_TYPES = {
    "draw_rectangle",
    "draw_circle",
    "draw_line",
    "draw_arrow",
    "draw_polygon",
    "write_text",
    "write_equation",
    "plot_function",
}
DEFAULT_STYLE = {"stroke": "ink", "fill": "none", "strokeWidth": 3}


def prune_semantic_references(objects):
    ids = {o["id"] for o in objects}
    for obj in objects:
        semantic = obj.get("semantic")
        if semantic and "relationships" in semantic:
            relationships = [r for r in semantic["relationships"] if r["targetId"] in ids]
            if len(relationships) != len(semantic["relationships"]):
                semantic["relationships"] = relationships
                obj["revision"] += 1


def prune_layout(layout, objects):
    ids = {o["id"] for o in objects}
    groups = [
        {**g, "objectIds": [key for key in g["objectIds"] if key in ids]} for g in layout["groups"]
    ]
    connectors = []
    for edge in layout["connectors"]:
        if all(edge[key] in ids for key in ("objectId", "fromId", "toId")):
            copy = dict(edge)
            if copy.get("labelId") and copy["labelId"] not in ids:
                copy["labelId"] = None
            connectors.append(copy)
    return {
        "groups": [g for g in groups if g["objectIds"]],
        "labels": [
            label
            for label in layout["labels"]
            if label["labelId"] in ids and label["containerId"] in ids
        ],
        "connectors": connectors,
        "allowedOverlaps": [
            p for p in layout["allowedOverlaps"] if p["a"] in ids and p["b"] in ids
        ],
    }


def empty_board():
    return {
        "protocolVersion": "1.0",
        "revision": 0,
        "objects": [],
        "tombstones": [],
        "appliedCommands": [],
    }


def canonical(value):
    def normalize(item):
        if isinstance(item, float) and item.is_integer():
            return int(item)
        if isinstance(item, list):
            return [normalize(v) for v in item]
        if isinstance(item, dict):
            return {k: normalize(v) for k, v in item.items()}
        return item

    return json.dumps(normalize(value), sort_keys=True, ensure_ascii=False, separators=(",", ":"))


def execute_commands(document: dict, inputs: list, make_id=lambda: str(uuid4())):
    commands = batch_adapter.validate_python(inputs)
    result = deepcopy(BoardDocument.model_validate(document).model_dump(exclude_unset=True))
    for model in commands:
        command = model.model_dump(exclude_unset=True)
        previous = next(
            (c for c in result["appliedCommands"] if c["commandId"] == command["commandId"]), None
        )
        if previous:
            if canonical(previous) != canonical(command):
                raise ValueError("Command ID reused with different content")
            continue
        kind = command["type"]
        if kind in CREATE_TYPES:
            identifier = command.get("id") or make_id()
            if identifier in result["tombstones"] or any(
                o["id"] == identifier for o in result["objects"]
            ):
                raise ValueError("Object ID exists or was deleted")
            result["objects"].append(
                {
                    "id": identifier,
                    "author": command.get("author") or "tutor",
                    "sourceTurnId": command.get("sourceTurnId"),
                    "revision": 1,
                    "highlighted": False,
                    "style": command.get("style") or deepcopy(DEFAULT_STYLE),
                    "data": command["data"],
                    **({"semantic": command["semantic"]} if "semantic" in command else {}),
                }
            )
        elif kind == "clear_board":
            removed = [
                o for o in result["objects"] if command["scope"] == "all" or o["author"] == "tutor"
            ]
            result["tombstones"].extend(o["id"] for o in removed)
            result["objects"] = [o for o in result["objects"] if o not in removed]
        else:
            obj = next((o for o in result["objects"] if o["id"] == command["objectId"]), None)
            if obj is None:
                raise ValueError("Unknown object ID")
            if (
                command.get("expectedRevision") is not None
                and obj["revision"] != command["expectedRevision"]
            ):
                raise ValueError("Object revision conflict")
            if obj["author"] == "student" and kind != "highlight_object":
                raise ValueError("Tutor cannot modify student work")
            if kind == "erase_object":
                result["objects"].remove(obj)
                result["tombstones"].append(obj["id"])
            else:
                if kind == "highlight_object":
                    obj["highlighted"] = command["active"]
                elif kind == "update_object":
                    if command.get("data"):
                        if command["data"]["kind"] != obj["data"]["kind"]:
                            raise ValueError("Cannot change kind")
                        obj["data"] = command["data"]
                    if command.get("style"):
                        obj["style"] = command["style"]
                    if "semantic" in command:
                        obj["semantic"] = command["semantic"]
                elif kind == "move_object":
                    data = obj["data"]
                    x, y, _, _ = data_bounds(data)
                    dx, dy = command["x"] - x, command["y"] - y
                    if data["kind"] in ("line", "arrow"):
                        for field in ("x1", "x2"):
                            data[field] += dx
                        for field in ("y1", "y2"):
                            data[field] += dy
                    elif data["kind"] == "polygon":
                        for point in data["points"]:
                            point["x"] += dx
                            point["y"] += dy
                    else:
                        data["x"] += dx
                        data["y"] += dy
                obj["revision"] += 1
        result["revision"] += 1
        if kind in ("erase_object", "clear_board"):
            prune_semantic_references(result["objects"])
        result["appliedCommands"].append(command)
        if result.get("layout") is not None:
            result["layout"] = prune_layout(result["layout"], result["objects"])
        # Validate after each operation, matching browser atomic-batch semantics.
        result = BoardDocument.model_validate(result).model_dump(exclude_unset=True)
    return result
