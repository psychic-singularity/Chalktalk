"""Small explicit reference vocabulary. Geometry never establishes ancestry."""

import re

from app.schemas.board import data_bounds


class Clarification(ValueError):
    pass


def center(obj):
    x, y, w, h = data_bounds(obj["data"])
    return x + w / 2, y + h / 2


def described_object(reference, objects):
    ignored = {
        "the",
        "a",
        "an",
        "showing",
        "called",
        "labeled",
        "labelled",
        "object",
        "please",
        "containing",
        "with",
        "value",
        "of",
        "ko",
        "karo",
    }

    def words(value):
        return set(re.findall(r"[^\W_]+", value.lower())) - ignored

    query = words(reference)
    candidates = []
    for obj in objects:
        semantic = obj.get("semantic")
        if not semantic or semantic["role"] == "node_label":
            continue
        corpus = semantic["label"] + " " + semantic["role"]
        if obj["data"]["kind"] == "text":
            corpus += " " + obj["data"]["text"]
        for label in objects:
            if label["data"]["kind"] == "text" and any(
                r["type"] == "labels" and r["targetId"] == obj["id"]
                for r in (label.get("semantic") or {}).get("relationships", [])
            ):
                corpus += " " + label["data"]["text"]
        if query and query.issubset(words(corpus)):
            candidates.append(obj)
    if len(candidates) != 1:
        raise Clarification(
            "Please identify one labeled object; that description is missing or ambiguous."
        )
    return candidates[0]


def resolve_reference(question, board):
    text = question.lower().strip().rstrip(".!?")
    match = re.fullmatch(
        r"(explain|highlight|remove) (?:the )?(left node|second equation|right subtree)", text
    )
    if not match:
        general = re.fullmatch(r"(highlight|explain|remove) (?:the )?(.+)", text)
        if not general:
            return None
        action, reference = general.groups()
        if (
            action == "explain"
            and not board["objects"]
            and not re.search(r"\b(this|that|existing)\b", reference)
        ):
            return None
        # A broad initial 'Explain <topic>' is a teaching question, not a forced reference.
        if action == "explain" and not any(
            term in reference
            for term in ("this", "that", "existing", "curve", "cell", "node", "equation", "diagram")
        ):
            return None
        if action == "remove":
            raise Clarification("Use an explicit supported node/equation/subtree removal target.")
        return action, [
            described_object(
                reference.replace("this ", "").replace("that ", "").replace("existing ", ""),
                board["objects"],
            )
        ]
    action, reference = match.groups()
    objects = board["objects"]
    if reference == "second equation":
        candidates = [o for o in objects if o["data"]["kind"] == "equation"]
        if len(candidates) < 2:
            raise Clarification("I need at least two equations. Which equation do you mean?")
        targets = [candidates[1]]
    else:
        nodes = [o for o in objects if (o.get("semantic") or {}).get("role") == "tree_node"]
        if not nodes:
            raise Clarification("Which labeled tree node do you mean? Start the binary tree demo.")
        if reference == "left node":
            left = min(center(o)[0] for o in nodes)
            targets = [o for o in nodes if abs(center(o)[0] - left) < 1]
            if len(targets) != 1:
                raise Clarification("Several nodes are equally far left. Please identify a label.")
        else:
            by_id = {o["id"]: o for o in nodes}
            children = {key: set() for key in by_id}
            parents = {key: set() for key in by_id}
            for obj in nodes:
                for rel in obj["semantic"].get("relationships", []):
                    if rel["type"] not in {"parent_of", "child_of"}:
                        continue
                    a, b = obj["id"], rel["targetId"]
                    if rel["type"] == "child_of":
                        a, b = b, a
                    if a not in by_id or b not in by_id:
                        raise Clarification("Hierarchy links must connect labeled tree nodes.")
                    children[a].add(b)
                    parents[b].add(a)
            roots = [key for key in by_id if not parents[key]]
            if len(roots) != 1 or any(len(p) > 1 for p in parents.values()):
                raise Clarification("The hierarchy is ambiguous. Please specify one valid tree.")
            visited, visiting = set(), set()

            def visit(key):
                if key in visiting:
                    raise Clarification(
                        "The hierarchy contains a cycle; no subtree will be removed."
                    )
                if key in visited:
                    return
                visiting.add(key)
                for child in children[key]:
                    visit(child)
                visiting.remove(key)
                visited.add(key)

            visit(roots[0])
            if len(visited) != len(nodes):
                raise Clarification("The hierarchy is disconnected or cyclic.")
            root_x = center(by_id[roots[0]])[0]
            right = [key for key in children[roots[0]] if center(by_id[key])[0] > root_x]
            if len(right) != 1:
                raise Clarification(
                    "The tree has no unique right child. Which subtree do you mean?"
                )
            selected = set()

            def collect(key):
                selected.add(key)
                for child in children[key]:
                    collect(child)

            collect(right[0])
            targets = [o for o in nodes if o["id"] in selected]
    if action == "remove":
        selected = {o["id"] for o in targets}
        # Follow explicit attachments only; proximity never establishes membership.
        for obj in objects:
            semantic = obj.get("semantic") or {}
            if semantic.get("role") not in {"tree_edge", "node_label"}:
                continue
            if any(
                r["type"] in {"connects_to", "labels"} and r["targetId"] in selected
                for r in semantic.get("relationships", [])
            ):
                targets.append(obj)
    if len(targets) > 30 or (action == "remove" and any(o["author"] != "tutor" for o in targets)):
        raise Clarification("This target set is too large or includes protected student objects.")
    return action, targets
