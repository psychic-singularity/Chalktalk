"""Small visual-teaching policy above the reusable drawing protocol.

Declared prerequisites and narrative links are checkable; semantic truth/naturalness are not.
These limits apply to teaching output, never to the standalone M1 whiteboard contract.
"""

import re

from app.providers.teaching_examples import topic_key
from app.schemas.teaching import SegmentPlan

# Ordered authored demo goals; unknown topics use explicit prerequisites, not invented curricula.
CURRICULA = {
    "binary_search": [
        ("sorted_order", "Establish sorted order and draw the array to make comparisons visible."),
        (
            "midpoint_comparison",
            "Highlight the midpoint to explain which half cannot contain the target.",
        ),
        (
            "halving_and_target",
            "Highlight the next midpoint to finish the incremental search example.",
        ),
    ],
    "pythagoras": [
        ("right_triangle", "Draw the right triangle to identify the legs and hypotenuse first."),
        (
            "squared_side_relation",
            "Write the squared relation to connect the diagram's side labels.",
        ),
        ("worked_3_4_5", "Substitute 3 and 4 to derive 9 plus 16 equals 25, then length 5."),
    ],
    "tcp_congestion_control": [
        (
            "congestion_window",
            "Explain the axes/window before drawing a simplified slow-start curve.",
        ),
        ("growth_modes", "Update the same curve to compare congestion avoidance with slow start."),
    ],
    "gradient_descent": [
        ("loss_and_slope", "Draw the loss valley to establish what downhill means before a step."),
        (
            "descent_step",
            "Move the same iterate to show a step opposite the slope and discuss step size.",
        ),
    ],
    "binary_tree": [
        ("child_limit", "State at most two children and use nodes to make the rule concrete."),
        ("leaf_case", "Use a zero-child leaf to check or disprove the exactly-two misconception."),
    ],
}

ACADEMIC_TERMS = {
    "binary_search": ["binary search", "sorted array", "midpoint", "target"],
    "pythagoras": ["Pythagoras", "right triangle", "legs", "hypotenuse", "squared"],
    "tcp_congestion_control": ["TCP", "congestion window", "slow start", "congestion avoidance"],
    "gradient_descent": ["gradient descent", "loss", "slope", "iterate", "learning rate"],
    "binary_tree": ["binary tree", "node", "children", "leaf"],
}


def academic_terms(topic):
    found = topic_key(topic)
    return ACADEMIC_TERMS.get(found[0], []) if found else []


class TeachingValidationError(ValueError):
    def __init__(self, code, hint, path="operations"):
        self.code, self.hint, self.path = code, hint, path
        super().__init__(code)


def teaching_focus(topic, introduced):
    found = topic_key(topic)
    sequence = CURRICULA.get(found[0], []) if found else []
    if not sequence:
        return None
    index = next(
        (i for i, (key, _) in enumerate(sequence) if key not in introduced), len(sequence) - 1
    )
    concept, goal = sequence[index]
    return {
        "conceptId": concept,
        "prerequisiteConceptIds": [key for key, _ in sequence[:index]],
        "goal": goal,
        "review": concept in introduced,
    }


def available_concepts(context):
    """Only explicit one-ahead contexts may depend on their pending playback step."""
    introduced = list(context.get("introducedConceptIds", []))
    summary = context.get("summary", {})
    if summary.get("prospectivePlayback"):
        introduced.extend(summary.get("prospectiveConceptIds", []))
    return list(dict.fromkeys(introduced))


def is_contextual_doubt(context):
    summary = context.get("summary", {})
    return bool(summary.get("interruptedLesson")) and not (
        summary.get("resumingLesson") or context.get("responseToMessageId")
    )


def validate_teaching(plan, context):
    """Validate teaching contracts before publication; allow one upstream repair."""
    if is_contextual_doubt(context):
        previous = [
            segment["narration"]
            for segment in context.get("completedSegments", [])
            if segment.get("turnId") == context.get("turnId")
        ]
        prospective = context.get("summary", {}).get("prospectivePlayback")
        if prospective:
            previous.append(prospective["narration"])
        normalized = " ".join(plan.narration.casefold().split())
        if any(normalized == " ".join(text.casefold().split()) for text in previous):
            raise TeachingValidationError(
                "repeated_doubt_segment",
                "Continue with a different "
                "explanation; do not repeat the preceding answer segment.",
                "narration",
            )
    if is_contextual_doubt(context) and not re.search(
        r"[.!?\u0964][\"'\u2019\u201d)]*$", plan.narration.strip()
    ):
        raise TeachingValidationError(
            "incomplete_doubt_sentence",
            "Return complete spoken sentences ending in punctuation within the narration limit; "
            "do not cut off an explanation or append punctuation to an unfinished clause.",
            "narration",
        )
    if plan.operations and not plan.cues:
        raise TeachingValidationError(
            "missing_triggers", "Supply exact narration cues covering every operation.", "cues"
        )
    previous = -1
    for cue in plan.cues:
        if not cue.phrase.strip():
            raise TeachingValidationError(
                "invalid_triggers", "Use a meaningful spoken phrase, not whitespace.", "cues"
            )
        offset = -len(cue.phrase)
        for _ in range(cue.occurrence):
            offset = plan.narration.find(cue.phrase, offset + len(cue.phrase))
        position = offset + (len(cue.phrase) if cue.edge == "end" else 0)
        if position < previous:
            raise TeachingValidationError(
                "trigger_order", "Order cues by their actual narration spans.", "cues"
            )
        previous = position
    if plan.operations and not plan.teaching:
        raise TeachingValidationError(
            "missing_visual_purpose",
            (
                "Provide teaching with a visualPurpose quoted exactly "
                "from narration explaining why this visual helps."
            ),
            "teaching",
        )
    if plan.teaching:
        introduced = set(available_concepts(context))
        required = set(plan.teaching.prerequisiteConceptIds)
        focus = context.get("teachingFocus")
        if focus and plan.teaching.conceptId not in introduced:
            if plan.teaching.conceptId != focus["conceptId"]:
                raise TeachingValidationError(
                    "prerequisite_order",
                    "Introduce teachingFocus.conceptId before later concepts.",
                    "teaching.conceptId",
                )
            required.update(focus["prerequisiteConceptIds"])
        if not required.issubset(introduced):
            raise TeachingValidationError(
                "unintroduced_prerequisite",
                "Prerequisites require delivered coverage or the explicit prospective playback "
                "step in this conditional one-ahead plan.",
                "teaching.prerequisiteConceptIds",
            )
    if re.search(
        ("```|\\\\(?:frac|sqrt|begin)\\b|\\$[^$]+\\$|(?m:^\\s*(?:#{1,6}\\s|[-*]\\s|\\d+\\.\\s))"),
        plan.narration,
    ):
        raise TeachingValidationError(
            "speech_markup",
            "Speak the reasoning conversationally; keep LaTeX in equation actions.",
            "narration",
        )
    existing = {
        (
            o["data"]["kind"],
            (o.get("semantic") or {}).get("label", "").strip().casefold(),
            (o.get("semantic") or {}).get("role"),
        ): f"board.objects.{index}.id"
        for index, o in enumerate(context.get("board", {}).get("objects", []))
    }
    for index, command in enumerate(plan.operations):
        op = command.model_dump(exclude_unset=True)
        data = op.get("data") or {}
        if data.get("kind") == "text" and (
            len(data["text"]) > 90 or len(data["text"].split()) > 12 or data["text"].count("\n") > 1
        ):
            raise TeachingValidationError(
                "board_paragraph",
                (
                    "Use a short label (90 code points, 12 words, at most two "
                    "lines); put explanations in narration."
                ),
                f"operations.{index}.data.text",
            )
        if data.get("kind") == "equation" and len(data["latex"]) > 160:
            raise TeachingValidationError(
                "equation_too_long",
                "Split a derivation across segments instead of writing a paragraph-sized equation.",
                f"operations.{index}.data.latex",
            )
        semantic = op.get("semantic") or {}
        signature = (
            data.get("kind"),
            semantic.get("label", "").strip().casefold(),
            semantic.get("role"),
        )
        if op.get("id") and signature in existing:
            raise TeachingValidationError(
                "duplicate_visual",
                (
                    f"This duplicates {existing[signature]}. Replace this create with "
                    "highlight_object/update_object and copy that ID into objectId. "
                    "For a genuinely distinct new object, use a distinct semantic label."
                ),
                f"operations.{index}",
            )
        if op.get("id"):
            existing[signature] = f"operations.{index}.id"
    return plan


def annotate_fixture(plan, context):
    """Author fixture intent/cues explicitly; the live generator must supply its own."""
    if not plan.operations or plan.teaching:
        return plan
    focus = context.get("teachingFocus") or teaching_focus(
        context.get("topic", context["question"]), []
    )
    if not focus:
        return plan
    purpose = plan.narration.split("।")[0].split(". ")[0].rstrip(".")
    data = plan.model_dump(exclude_unset=True)
    data["teaching"] = {
        "conceptId": focus["conceptId"],
        "prerequisiteConceptIds": focus["prerequisiteConceptIds"],
        "visualPurpose": purpose,
    }
    data["cues"] = [
        {
            "cueId": "fixture-cue",
            "phrase": purpose,
            "operationIndices": list(range(len(plan.operations))),
        }
    ]
    return SegmentPlan.model_validate(data)
