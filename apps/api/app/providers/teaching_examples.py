"""Original authored keyless M2.1 lessons, not arbitrary-question generation."""

import json
from copy import deepcopy

from app.config import REPO_ROOT
from app.schemas.board import data_bounds
from app.schemas.teaching import SegmentPlan

TOPICS = {
    "binary search": ("binary_search", "Binary search"),
    "pythag": ("pythagoras", "Pythagorean theorem"),
    "tcp": ("tcp_congestion_control", "TCP congestion control"),
    "gradient descent": ("gradient_descent", "Gradient descent"),
    "binary tree": ("binary_tree", "Binary tree"),
}

OBJECTIVES = {
    "binary_search": [
        "Use sorted order to safely discard half the candidates.",
        "Trace midpoint comparisons to find a target.",
    ],
    "pythagoras": [
        "Identify the hypotenuse of a right triangle.",
        "Use squared lengths to solve a 3-4-5 example.",
    ],
    "tcp_congestion_control": [
        "Compare slow start and congestion avoidance growth.",
        "Read a simplified congestion window graph.",
    ],
    "gradient_descent": [
        "Relate loss minimization to moving downhill.",
        "Explain the direction and size of a gradient step.",
    ],
    "binary_tree": [
        "Distinguish at most two children from exactly two.",
        "Recognize a leaf as a valid zero-child node.",
    ],
}


def topic_key(text):
    return next((value for term, value in TOPICS.items() if term in text.lower()), None)


def lesson_for_question(question, previous, make_id, explicit=False):
    known = topic_key(question)
    topic = (
        known[1]
        if known
        else previous["topic"]
        if previous and not explicit
        else question.strip()[:160]
    )
    if previous and topic.lower() == previous["topic"].lower():
        return deepcopy(previous)
    return {
        "lessonId": make_id(),
        "topic": topic,
        "learningObjectives": OBJECTIVES[known[0]]
        if known
        else [f"Explain {topic} using a diagram and a reasoned answer."],
        "outline": ["Introduce the idea", "Work through a visual step", "Check understanding"],
    }


def resolve_seed(stage, context):
    """Local fixture aliases become actual committed IDs on subsequent segments."""
    stage = deepcopy(stage)
    by_label = {
        o["semantic"]["label"]: o["id"] for o in context["board"]["objects"] if o.get("semantic")
    }
    for op in stage["operations"]:
        if "objectId" in op:
            op["objectId"] = by_label.get(op["objectId"], op["objectId"])
    return stage


def scene_stage(name, index, context):
    scenes = json.loads((REPO_ROOT / "fixtures/teaching-scenes.json").read_text(encoding="utf-8"))
    return resolve_seed(scenes[name][index], context)


def occupies_existing_scene(stage, context):
    # Conservative fixture admission only, not a second layout engine. Keep the
    # learner's current diagram rather than silently moving it to fit a new topic.
    for operation in stage["operations"]:
        if "id" not in operation:
            continue
        x, y, width, height = data_bounds(operation["data"])
        for obj in context["board"]["objects"]:
            ox, oy, ow, oh = data_bounds(obj["data"])
            if x < ox + ow + 4 and x + width + 4 > ox and y < oy + oh + 4 and y + height + 4 > oy:
                return True
    return False


NARRATIONS = {
    "binary_search": [
        (
            "Binary search starts with a sorted array. Our target is 12.",
            "Binary search में sorted array चाहिए। हमारा target 12 है।",
            "Binary search ke liye sorted array chahiye. Hamara target 12 hai.",
        ),
        (
            "The midpoint is 8. Since 12 is greater, keep only the right half.",
            "Midpoint 8 है। Target 12 बड़ा है, इसलिए right half रखें।",
            "Midpoint 8 hai. Target 12 bada hai, isliye right half rakho.",
        ),
        (
            (
                "The next midpoint is 12, so the target is found. Each "
                "comparison halves the remaining range."
            ),
            "अगला midpoint 12 है, इसलिए target मिल गया। हर comparison में बची range आधी होती है।",
            (
                "Agla midpoint 12 hai, toh target mil gaya. Har "
                "comparison remaining range ko half karta hai."
            ),
        ),
    ],
    "pythagoras": [
        (
            "Start with a right triangle. The hypotenuse is opposite the right angle.",
            "पहले right triangle बनाते हैं। Hypotenuse समकोण के सामने है।",
            "Pehle right triangle banao. Hypotenuse right angle ke opposite hai.",
        ),
        (
            (
                "Pythagoras relates the squares of the two legs to the "
                "square of the hypotenuse: a squared plus b squared "
                "equals c squared."
            ),
            "Pythagoras में दोनों legs के squares का योग hypotenuse के square के बराबर है।",
            "Pythagoras mein dono legs ke squares ka sum hypotenuse ke square ke equal hai.",
        ),
        (
            (
                "For legs 3 and 4, 9 plus 16 equals 25, so the hypotenuse "
                "is 5. Adding lengths 3 and 4 would give the wrong "
                "answer."
            ),
            (
                "Legs 3 और 4 के लिए 9 और 16 का योग 25 है, इसलिए "
                "hypotenuse 5 है। Lengths को सीधे जोड़ना गलत है।"
            ),
            (
                "Legs 3 aur 4 ke liye 9 plus 16 equals 25, toh hypotenuse "
                "5 hai. Lengths ko seedha add karna galat hai."
            ),
        ),
    ],
    "tcp_congestion_control": [
        (
            "This simplified TCP graph shows congestion window against time during slow start.",
            "यह सरल TCP graph slow start में time के साथ congestion window दिखाता है।",
            "Yeh simplified TCP graph slow start mein time ke saath congestion window dikhata hai.",
        ),
        (
            (
                "Now change the same curve to congestion avoidance: "
                "linear growth replaces exponential growth. Actual TCP "
                "behavior also depends on acknowledgements and loss."
            ),
            (
                "उसी curve को congestion avoidance में बदलें: exponential "
                "की जगह linear growth है। वास्तविक TCP में "
                "acknowledgements और loss भी महत्वपूर्ण हैं।"
            ),
            (
                "Ab usi curve ko congestion avoidance mein badlo: "
                "exponential ki jagah linear growth hai. Actual TCP "
                "acknowledgements aur loss par bhi depend karta hai."
            ),
        ),
    ],
    "gradient_descent": [
        (
            (
                "Think of loss as a valley and the iterate as a walker "
                "seeking lower ground. The curve is a simple quadratic "
                "loss."
            ),
            ("Loss को घाटी और iterate को नीचे जाने वाला यात्री समझें। Curve एक सरल quadratic loss है।"),
            (
                "Loss ko valley aur iterate ko neeche jaata walker "
                "samjho. Curve ek simple quadratic loss hai."
            ),
        ),
        (
            (
                "Move the same iterate downhill. A gradient step goes "
                "opposite the local slope; a smaller learning rate gives "
                "a smaller step, not a guarantee of the global minimum."
            ),
            (
                "उसी iterate को नीचे ले जाएँ। Gradient step स्थानीय slope "
                "की उलटी दिशा में है; छोटी learning rate छोटा step देती "
                "है, global minimum की गारंटी नहीं।"
            ),
            (
                "Usi iterate ko downhill le jao. Gradient step local "
                "slope ke opposite hota hai; chhoti learning rate chhota "
                "step deti hai, global minimum ki guarantee nahi."
            ),
        ),
    ],
}

CHECKS = {
    "binary_search": "Why must the array be sorted before discarding half?",
    "pythagoras": "Why is the hypotenuse 5 rather than 7 for legs 3 and 4?",
    "tcp_congestion_control": "How does congestion avoidance growth differ from slow start?",
    "gradient_descent": "Which direction should a gradient step take relative to the slope?",
}

# Reasons are spoken, not hidden labels. Existing detail supplies the next worked step.
VISUAL_REASONS = {
    "binary_search": [
        (
            "Let's draw a sorted array so we can compare the target with visible values",
            "Sorted array बनाते हैं ताकि target को values से तुलना कर सकें",
            "Sorted array banate hain taaki target ko visible values se compare kar sakein",
        ),
        (
            "Let's highlight the midpoint so we can decide which half is too small",
            "Midpoint को highlight करते हैं ताकि तय करें कौन सा half छोटा है",
            "Midpoint highlight karte hain taaki decide karein kaunsa half chhota hai",
        ),
        (
            "Let's highlight the next midpoint to show where our target is found",
            "अगला midpoint highlight करते हैं ताकि मिला हुआ target दिखे",
            "Agla midpoint highlight karte hain taaki mila hua target dikhe",
        ),
    ],
    "pythagoras": [
        (
            "Let's draw a right triangle so we can identify the hypotenuse before using a formula",
            "Right triangle बनाते हैं ताकि formula से पहले hypotenuse पहचान सकें",
            "Right triangle banate hain taaki formula se pehle hypotenuse pehchaan sakein",
        ),
        (
            "Let's write the squared relation to connect the diagram's legs with its hypotenuse",
            "Squared relation लिखते हैं ताकि diagram के legs को hypotenuse से जोड़ सकें",
            "Squared relation likhte hain taaki diagram ke legs ko hypotenuse se jod sakein",
        ),
        (
            "Let's substitute 3 and 4 in the same relation to derive the missing length",
            "उसी relation में 3 और 4 रखते हैं ताकि missing length निकाल सकें",
            "Usi relation mein 3 aur 4 rakhte hain taaki missing length nikaal sakein",
        ),
    ],
    "tcp_congestion_control": [
        (
            (
                "Let's draw a simplified congestion window curve against "
                "time so slow start growth is visible"
            ),
            "Congestion window को time के साथ बनाते हैं ताकि slow start की growth दिखे",
            "Congestion window ko time ke saath banate hain taaki slow start ki growth dikhe",
        ),
        (
            "Let's update the same curve so we can compare congestion avoidance with slow start",
            "उसी curve को बदलते हैं ताकि congestion avoidance को slow start से तुलना कर सकें",
            "Usi curve ko badalte hain taaki congestion avoidance ko slow start se compare karein",
        ),
    ],
    "gradient_descent": [
        (
            (
                "Let's draw a loss valley and a walker so the slope and "
                "downhill direction become visible"
            ),
            "Loss की घाटी और यात्री बनाते हैं ताकि slope और downhill दिशा दिखें",
            "Loss ki valley aur walker banate hain taaki slope aur downhill direction dikhein",
        ),
        (
            "Let's move the same iterate downhill to show why a gradient step opposes the slope",
            ("उसी iterate को नीचे ले जाते हैं ताकि समझें gradient step slope की उलटी दिशा में क्यों है"),
            (
                "Usi iterate ko downhill le jaate hain taaki samjhein "
                "gradient step slope ke opposite kyun hai"
            ),
        ),
    ],
}


def visual_narration(topic, index, language, detail):
    language_index = {"en": 0, "hi": 1, "hinglish": 2}[language]
    reason = VISUAL_REASONS[topic][index][language_index]
    # Retain the worked reasoning, but avoid repeating a disconnected scene announcement.
    if index == 0:
        separator = "। " if language == "hi" else ". "
        detail = detail.split(separator, 1)[1] if separator in detail else ""
    separator = "। " if language == "hi" else ". "
    return reason + separator + detail


FOLLOWUPS = {
    "binary_search": (
        (
            "Sorted order makes discarding safe: when the target is "
            "greater than the midpoint, everything on the left is too "
            "small."
        ),
        (
            "Sorted order से आधा भाग हटाना सही है: target midpoint से "
            "बड़ा हो, तो बाईं ओर सभी values छोटी हैं।"
        ),
        (
            "Sorted order ki wajah se half discard karna safe hai: "
            "target midpoint se bada ho, toh left ki saari values "
            "chhoti hain."
        ),
    ),
    "pythagoras": NARRATIONS["pythagoras"][-1],
    "tcp_congestion_control": NARRATIONS["tcp_congestion_control"][-1],
    "gradient_descent": NARRATIONS["gradient_descent"][-1],
}

FOLLOWUP_TERMS = {
    "binary_search": ("sorted", "midpoint", "half", "target", "order", "search", "cell"),
    "pythagoras": ("hypotenuse", "leg", "triangle", "square", "pythag"),
    "tcp_congestion_control": (
        "window",
        "slow start",
        "congestion",
        "growth",
        "acknowledg",
        "loss",
        "curve",
    ),
    "gradient_descent": (
        "gradient",
        "loss",
        "slope",
        "downhill",
        "learning rate",
        "valley",
        "iterate",
    ),
}


def example_plan(context):
    found = topic_key(context.get("topic", "") or context["question"])
    if not found or found[0] not in NARRATIONS:
        return None
    key = found[0]
    index = context["segmentIndex"]
    objects = context["board"]["objects"]
    # Follow-up questions use the same scene, rather than replaying an initial illustration.
    previous = [o for o in objects if (o.get("semantic") or {}).get("role") == key]
    if (
        key == "tcp_congestion_control"
        and index == 0
        and any(
            term in context["question"].lower()
            for term in ("double", "doubl", "har rtt", "every rtt")
        )
    ):
        texts = {
            "en": (
                "Let's use the existing curve to explain slow start: "
                "each ACK adds one MSS to cwnd. A window of W segments produces "
                "about W ACKs over one RTT, so it grows to roughly 2W. "
                "This idealized doubling differs from congestion avoidance; delayed ACKs, limits "
                "and congestion can change actual growth."
            ),
            "hi": (
                "मौजूदा curve से slow start समझें: हर ACK पर cwnd में एक MSS जुड़ता है। "
                "W segments की window से एक RTT में लगभग W ACKs आते हैं, इसलिए window लगभग 2W होती है। "
                "यह आदर्श doubling है, congestion avoidance नहीं; delayed ACKs, limits और congestion "
                "से वृद्धि बदल सकती है।"
            ),
            "hinglish": (
                "Existing curve se slow start samjhein: har ACK par cwnd mein ek MSS judta hai. "
                "W segments ki window se ek RTT mein lagbhag W ACKs aate hain, "
                "isliye window roughly 2W hoti hai. Yeh ideal doubling hai, "
                "congestion avoidance nahi; delayed ACKs, limits "
                "aur congestion growth badal sakte hain."
            ),
        }
        target = (
            previous[0] if previous else next((o for o in objects if o["author"] == "tutor"), None)
        )
        return SegmentPlan(
            narration=texts[context["language"]],
            operations=[
                {
                    "type": "highlight_object",
                    "commandId": "tcp-doubling-focus",
                    "objectId": target["id"],
                    "active": True,
                }
            ]
            if target
            else [],
            referencedObjectIds=[target["id"]] if target else [],
            isFinal=True,
        )
    if index == 0 and previous:
        if not any(term in context["question"].lower() for term in FOLLOWUP_TERMS[key]):
            return SegmentPlan(
                narration=(
                    "Demo cannot answer this follow-up. Choose a supported topic/reference "
                    "or use live mode for arbitrary questions."
                ),
                operations=[],
                isFinal=True,
            )
        target = next((o for o in previous if o["highlighted"]), previous[0])
        return SegmentPlan(
            narration={
                "en": "Let's highlight the existing diagram so we can explain your doubt. ",
                "hi": "मौजूदा diagram highlight करते हैं ताकि आपका सवाल समझा सकें। ",
                "hinglish": (
                    "Existing diagram highlight karte hain taaki aapka doubt samjha sakein. "
                ),
            }[context["language"]]
            + FOLLOWUPS[key][{"en": 0, "hi": 1, "hinglish": 2}[context["language"]]],
            operations=[
                {
                    "type": "highlight_object",
                    "commandId": "reuse",
                    "objectId": target["id"],
                    "active": True,
                }
            ],
            referencedObjectIds=[target["id"]],
            isFinal=True,
            check=CHECKS[key],
        )
    index = min(index, len(NARRATIONS[key]) - 1)
    stage = scene_stage(key, index, context)
    if occupies_existing_scene(stage, context):
        return SegmentPlan(
            narration=(
                "This Demo step needs space occupied by your existing diagram. "
                "Start a fresh session for this topic; the current scene has been preserved."
            ),
            operations=[],
            isFinal=True,
        )
    final = index == len(NARRATIONS[key]) - 1
    language_index = {"en": 0, "hi": 1, "hinglish": 2}[context["language"]]
    return SegmentPlan(
        narration=visual_narration(
            key, index, context["language"], NARRATIONS[key][index][language_index]
        ),
        operations=stage["operations"],
        layout=stage.get("layout"),
        isFinal=final,
        check=CHECKS[key] if final else None,
    )
