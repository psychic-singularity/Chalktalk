"""Single-process bounded M2 sessions with immutable text segment manifests."""

import asyncio
import json
import logging
import re
import time
from copy import deepcopy
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime
from uuid import uuid4

from app.board.reducer import CREATE_TYPES, empty_board, execute_commands
from app.providers.openrouter import OpenRouterPlanner
from app.providers.teaching import GeminiPlanner, ProviderFailure, fixture_plan, repair_feedback
from app.providers.teaching_examples import lesson_for_question
from app.schemas.board import BoardDocument, LayoutMetadata, command_adapter
from app.schemas.teaching import (
    LearnerUpdate,
    Lesson,
    SegmentPlan,
    SessionView,
    TeachingContext,
    TextSegment,
    TurnView,
)
from app.services.graph_facts import traversal_previews
from app.services.references import Clarification, resolve_reference
from app.services.semantic_graph import graph_context
from app.services.teaching_quality import (
    TeachingValidationError,
    academic_terms,
    annotate_fixture,
    teaching_focus,
    validate_teaching,
)
from app.services.visual_compiler import PreparedSegment, catalog

DRAWING_SCHEMA = command_adapter.json_schema()
logger = logging.getLogger(__name__)


def uid():
    return str(uuid4())


def plan_payload(plan):
    # Omission preserves metadata; explicit null clears it in the existing protocol.
    # Expanding command defaults would turn a geometry update into a semantic erase.
    payload = plan.model_dump()
    payload["operations"] = [op.model_dump(exclude_unset=True) for op in plan.operations]
    return payload


class SessionError(Exception):
    def __init__(self, status, code, message):
        self.status, self.code, self.message = status, code, message


@dataclass
class Record:
    id: str
    preferences: dict
    touched: float
    board: dict = field(default_factory=empty_board)
    epoch: int = 0
    learner_revision: int = 0
    active: str | None = None
    messages: list = field(default_factory=list)
    concepts: dict = field(default_factory=dict)
    turns: dict = field(default_factory=dict)
    requests: dict = field(default_factory=dict)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)
    lesson: dict | None = None
    visual_keys: dict = field(default_factory=dict)
    pending_check: str | None = None


class TeachingService:
    def __init__(self, settings, planner=None, clock=time.time):
        self.settings, self.clock = settings, clock
        self.planner = planner or (
            OpenRouterPlanner(settings)
            if settings.teaching_provider == "openrouter"
            else GeminiPlanner(settings)
        )
        self.sessions, self.creations = {}, {}
        self.tasks = set()
        self.jobs = 0
        self.create_lock = asyncio.Lock()

    def cleanup(self):
        now = self.clock()
        for sid, session in list(self.sessions.items()):
            if now - session.touched >= 3600:
                del self.sessions[sid]
                for task in self.tasks:
                    if task.get_name().startswith(sid + ":"):
                        task.cancel()
            else:
                for turn in session.turns.values():
                    if session.active == turn["id"] and now - turn["started"] > 240:
                        self.fail(
                            session, turn, "turn_expired", "Turn expired. Submit a new question."
                        )
        self.creations = {
            key: val for key, val in self.creations.items() if val[1] in self.sessions
        }

    async def close(self):
        for task in self.tasks:
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)

    def get(self, sid):
        self.cleanup()
        if sid not in self.sessions:
            raise SessionError(
                404, "session_missing", "Session expired or unknown. Start a new session."
            )
        return self.sessions[sid]

    def view(self, s):
        return SessionView.model_validate(
            {
                "protocolVersion": "1.0",
                **s.preferences,
                "id": s.id,
                "epoch": s.epoch,
                "boardRevision": s.board["revision"],
                "learnerRevision": s.learner_revision,
                "activeTurnId": s.active,
                "pendingCheckId": s.pending_check,
                "expiresAt": datetime.fromtimestamp(s.touched + 3600, UTC).isoformat(),
                "mode": self.settings.app_mode,
                "board": s.board,
                "messages": s.messages,
                "concepts": list(s.concepts.values()),
                "lesson": s.lesson,
            }
        ).model_dump(exclude_unset=True)

    def turn_view(self, s, tid, after=-1):
        if tid not in s.turns:
            raise SessionError(404, "turn_missing", "Turn is not part of this session.")
        t = s.turns[tid]
        return TurnView.model_validate(
            {
                "protocolVersion": "1.0",
                "turnId": tid,
                "epoch": t["epoch"],
                "mode": self.settings.app_mode,
                "status": t["status"],
                "segments": [seg for seg in t["segments"] if seg["index"] > after],
                "acknowledgedIndex": t["ack"],
                "hasMore": t["status"] == "generating",
                "error": t["error"],
                "lesson": t["lesson"],
            }
        ).model_dump(exclude_unset=True)

    async def create(self, body):
        async with self.create_lock:
            self.cleanup()
            data = body.model_dump()
            key = data.pop("requestId")
            if key in self.creations:
                previous, sid, response = self.creations[key]
                if previous != data:
                    raise SessionError(
                        409, "request_reused", "Request ID was reused with different content."
                    )
                return deepcopy(response)
            if len(self.sessions) >= 100:
                raise SessionError(
                    429, "session_limit", "Session capacity reached. Retry after expiry."
                )
            s = Record(uid(), data, self.clock())
            response = self.view(s)
            self.sessions[s.id] = s
            self.creations[key] = (data, s.id, response)
            return response

    def replay(self, s, body, operation):
        data = {"operation": operation, **body.model_dump()}
        key = body.requestId
        if key in s.requests:
            previous, result = s.requests[key]
            if previous != data:
                raise SessionError(
                    409, "request_reused", "Request ID was reused with different content."
                )
            return deepcopy(result)
        if len(s.requests) >= 500:
            raise SessionError(
                429, "request_limit", "Start a new session; request retention limit reached."
            )
        if body.baseRevision != s.board["revision"]:
            raise SessionError(
                409, "revision_conflict", "Board changed. Refresh session before continuing."
            )
        return None

    def remember(self, s, body, operation, result):
        s.touched = self.clock()
        s.requests[body.requestId] = (
            {"operation": operation, **body.model_dump()},
            deepcopy(result),
        )
        return result

    async def preferences(self, sid, body):
        s = self.get(sid)
        async with s.lock:
            if (prior := self.replay(s, body, "preferences")) is not None:
                return prior
            if s.active:
                raise SessionError(
                    409, "active_turn", "Finish text delivery before changing preferences."
                )
            s.preferences = body.model_dump(exclude={"requestId", "baseRevision"})
            s.touched = self.clock()
            return self.remember(s, body, "preferences", self.view(s))

    async def question(self, sid, body):
        s = self.get(sid)
        async with s.lock:
            if (prior := self.replay(s, body, "question")) is not None:
                return prior
            if s.active:
                raise SessionError(
                    409, "active_turn", "Finish text delivery before asking another question."
                )
            if len(s.turns) >= 100 or len(s.messages) > 390:
                raise SessionError(
                    429, "history_limit", "Start a new session; history limit reached."
                )
            if self.jobs >= 2:
                raise SessionError(
                    429, "generation_limit", "Two segments are being prepared. Retry shortly."
                )
            next_lesson = lesson_for_question(
                body.topic or body.question, s.lesson, uid, explicit=body.topic is not None
            )
            response_to = body.responseToMessageId
            if body.intent == "question" and response_to:
                raise SessionError(
                    422, "conflicting_intent", "Choose a question or a check answer."
                )
            if (
                not response_to
                and body.intent != "question"
                and "intent" in body.model_fields_set
                and not body.topic
            ):
                response_to = s.pending_check
            if body.intent == "answer" and not response_to:
                raise SessionError(422, "unknown_check", "There is no pending check to answer.")
            if response_to:
                check = next(
                    (
                        m
                        for m in s.messages
                        if m["id"] == response_to and m["role"] == "tutor" and m.get("check")
                    ),
                    None,
                )
                check_turn = s.turns.get(check["turnId"]) if check else None
                if (
                    response_to != s.pending_check
                    or not check_turn
                    or check_turn["lesson"]["lessonId"] != next_lesson["lessonId"]
                ):
                    raise SessionError(
                        422, "unknown_check", "Answer a delivered check from this lesson."
                    )
            s.epoch += 1
            tid = uid()
            message = {"id": uid(), "role": "student", "turnId": tid, "text": body.question}
            s.messages.append(message)
            t = {
                "id": tid,
                "epoch": s.epoch,
                "question": body.question,
                "student": message["id"],
                "segments": [],
                "ack": -1,
                "projected": deepcopy(s.board),
                "status": "generating",
                "error": None,
                "started": self.clock(),
                "operations": 0,
                "lesson": next_lesson,
                "responseToMessageId": response_to,
                "documentContext": [d.model_dump() for d in body.documentContext],
            }
            s.turns[tid], s.active = t, tid
            self.schedule(s, t)
            return self.remember(s, body, "question", self.turn_view(s, tid))

    def schedule(self, s, t):
        self.jobs += 1
        task = asyncio.create_task(self.generate(s, t), name=s.id + ":" + t["id"])
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)

    def context(self, s, t):
        # A queued plan is never visual context. The next segment starts only after delivery.
        objects = s.board["objects"]
        if len(objects) > 100:
            raise ValueError("Too many objects for planner context")
        recent_turns = set(list(dict.fromkeys(m["turnId"] for m in reversed(s.messages)))[:6])
        history = [m for m in s.messages if m["turnId"] in recent_turns]
        completed = [
            {
                "segmentId": seg["segmentId"],
                "turnId": turn["id"],
                "narration": seg["narration"],
                "check": seg.get("check"),
                "lessonId": turn["lesson"]["lessonId"],
                "teaching": seg.get("teaching"),
            }
            for turn in s.turns.values()
            if turn["id"] in recent_turns
            for seg in turn["segments"]
            if seg["index"] <= turn["ack"]
        ]
        lesson = t.get("lesson") or lesson_for_question(t["question"], s.lesson, uid)
        introduced = list(
            dict.fromkeys(
                seg["teaching"]["conceptId"]
                for turn in s.turns.values()
                if turn["lesson"]["lessonId"] == lesson["lessonId"]
                for seg in turn["segments"]
                if seg["index"] <= turn["ack"] and seg.get("teaching")
            )
        )
        context = {
            **s.preferences,
            "question": t["question"],
            "studentMessageId": t["student"],
            "segmentIndex": len(t["segments"]),
            "remainingSegments": 8 - len(t["segments"]),
            "lesson": lesson,
            "topic": lesson["topic"],
            "turnId": t["id"],
            "responseToMessageId": t.get("responseToMessageId"),
            "documentContext": t.get("documentContext", []),
            "board": {
                "objects": objects,
                "revision": s.board["revision"],
                "layout": s.board.get("layout"),
            },
            "completedSegments": completed,
            "introducedConceptIds": introduced,
            "teachingFocus": teaching_focus(lesson["topic"], introduced),
            "messages": history,
            "summary": {
                "semanticGraph": graph_context(s.board, s.visual_keys.get(lesson["lessonId"], {})),
                "answeringCheck": next(
                    (m["check"] for m in s.messages if m["id"] == t.get("responseToMessageId")),
                    None,
                ),
                "previousChecks": [
                    m["check"]
                    for m in s.messages
                    if m.get("check")
                    and s.turns[m["turnId"]]["lesson"]["lessonId"] == lesson["lessonId"]
                ][-16:],
                "omittedMessageCount": len(s.messages) - len(history),
                "knownConceptIds": sorted(s.concepts),
                "remainingOperations": 200 - t.get("operations", 0),
                "visualCatalog": catalog(s.board, s.visual_keys.get(lesson["lessonId"], {})),
                "traversalPreviews": traversal_previews(
                    s.visual_keys.get(lesson["lessonId"], {}), {obj["id"] for obj in objects}
                ),
                "visualBindings": {
                    key: asdict(binding)
                    for key, binding in s.visual_keys.get(lesson["lessonId"], {}).items()
                },
                "note": "Older text omitted; retained concept evidence and current board follow.",
            },
            "concepts": list(s.concepts.values()),
            "glossary": academic_terms(lesson["topic"]),
            "drawingCommandSchema": DRAWING_SCHEMA,
            "commandExamples": fixture_plan(
                {"language": "en", "question": "pythagoras", "segmentIndex": 0}
            ).model_dump()["operations"][:1],
        }
        context = TeachingContext.model_validate(context).model_dump()
        if len(json.dumps(context, ensure_ascii=False).encode()) > 102400:
            raise ValueError("Planner context exceeds budget; start a new session")
        return context

    def prepare(self, plan, s, t, trusted=False):
        """Reserve IDs, protect ownership and validate the entire projected batch."""
        plan = plan.model_dump(exclude_unset=True)
        ops = plan["operations"]
        base = s.board
        lesson = t.get("lesson") or lesson_for_question(t["question"], s.lesson, uid)
        if plan.get("lesson"):
            proposed = Lesson.model_validate(plan["lesson"]).model_dump()
            if proposed["lessonId"] != lesson["lessonId"]:
                raise ValueError("Lesson ID cannot change")
            if t["segments"] and proposed != lesson:
                raise ValueError("Lesson metadata is immutable after first segment")
            lesson = proposed
        plan["lesson"] = lesson
        plan["continuation"] = plan.get("continuation") or (
            "awaiting_answer"
            if plan.get("check") and plan["isFinal"]
            else "complete"
            if plan["isFinal"]
            else "continue"
        )
        if len(t["segments"]) == 7 and not plan["isFinal"]:
            raise ValueError("Last segment must finish the turn")
        if t["operations"] + len(ops) > 200:
            raise ValueError("Turn command budget exceeded")
        aliases = {}
        active = {o["id"] for o in base["objects"]}
        existing = active | set(base["tombstones"])
        if not set(plan.get("referencedObjectIds", [])).issubset(active):
            raise ValueError("Reference is not in the committed scene")
        allowed_sources = {
            (d["documentId"], d["page"], d["chunkId"]) for d in t.get("documentContext", [])
        }
        for ref in plan.get("sourceReferences", []):
            if (ref["documentId"], ref["page"], ref["chunkId"]) not in allowed_sources:
                raise ValueError("Source reference is not provided in this turn")
        for op in ops:
            if op["type"] in CREATE_TYPES:
                key = op.get("id")
                if not key or key in aliases or key in existing or not op.get("semantic"):
                    raise ValueError("Creation needs a fresh local ID and semantics")
                if op.get("author") == "student":
                    raise ValueError("Tutor cannot create student work")
                aliases[key] = uid()
        for op in ops:
            op["commandId"] = uid()
            if op["type"] in CREATE_TYPES:
                op["id"], op["author"], op["sourceTurnId"] = aliases[op["id"]], "tutor", t["id"]
            else:
                if not trusted and op["type"] not in {
                    "highlight_object",
                    "update_object",
                    "move_object",
                }:
                    raise ValueError("Destructive model operations are forbidden")
                if op["type"] == "clear_board":
                    raise ValueError("Clear is not a teaching command")
                op["objectId"] = aliases.get(op["objectId"], op["objectId"])
            for rel in (op.get("semantic") or {}).get("relationships", []):
                rel["targetId"] = aliases.get(rel["targetId"], rel["targetId"])
        references = set(plan.get("referencedObjectIds", []))
        for op in ops:
            if op.get("objectId") in active:
                references.add(op["objectId"])
            for rel in (op.get("semantic") or {}).get("relationships", []):
                if rel["targetId"] in active:
                    references.add(rel["targetId"])
        plan["referencedObjectIds"] = sorted(references)
        if ops and not plan.get("cues"):
            plan["cues"] = [
                {
                    "cueId": uid(),
                    "phrase": plan["narration"],
                    "operationIndices": list(range(len(ops))),
                }
            ]
        for cue in plan.get("cues", []):
            cue["cueId"] = uid()
        projected = execute_commands(base, ops) if ops else deepcopy(base)
        if plan.get("layout"):
            intent = LayoutMetadata.model_validate(plan["layout"]).model_dump()
            for group in intent["groups"]:
                group["id"] = uid()
                group["objectIds"] = [aliases.get(key, key) for key in group["objectIds"]]
            for category in ("labels", "connectors", "allowedOverlaps"):
                for relation in intent[category]:
                    for key, value in relation.items():
                        if key.endswith("Id") or key in {"a", "b"}:
                            relation[key] = aliases.get(value, value)
            previous = base.get("layout") or {key: [] for key in intent}
            merged = {key: previous[key] + intent[key] for key in intent}
            projected = BoardDocument.model_validate({**projected, "layout": merged}).model_dump(
                exclude_unset=True
            )
            plan["layout"] = merged
        update = plan.get("learnerUpdate")
        # Preserve the legacy deterministic rubric. Broader live assessments need a
        # delivered check and a literal quote from the current student answer.
        expected = fixture_plan(self.context(s, t)).learnerUpdate
        if update:
            parsed = LearnerUpdate.model_validate(update)
            if not (expected and parsed == expected):
                if not t.get("responseToMessageId") or not parsed.evidenceQuote:
                    raise ValueError("Understanding update requires a student check answer/quote")
                check = next(
                    (
                        m
                        for m in s.messages
                        if m["id"] == t["responseToMessageId"]
                        and m["role"] == "tutor"
                        and m.get("check")
                    ),
                    None,
                )
                if not check or parsed.evidenceQuote not in t["question"]:
                    raise ValueError("Unknown check or fabricated evidence quote")
                if parsed.misconception == "suspected" and not parsed.description:
                    raise ValueError("A suspected misconception needs a description")
            if parsed.evidenceMessageId != t["student"] or t["segments"]:
                raise ValueError("Evidence must be the current student message, once per turn")
            if parsed.conceptId not in s.concepts and len(s.concepts) >= 20:
                raise ValueError("Concept limit reached")
        elif expected and not t["segments"]:
            plan["learnerUpdate"] = expected.model_dump()
        if (
            self.settings.app_mode == "live"
            and not ops
            and plan["continuation"] == "continue"
            and plan.get("teaching")
            and plan["teaching"]["conceptId"] in self.context(s, t)["introducedConceptIds"]
        ):
            raise TeachingValidationError(
                "no_teaching_progress",
                "These ensures change nothing and this concept was already introduced. "
                "Advance the existing example, highlight the next relevant object, "
                "or finish with a focused check. Do not restart the diagram.",
                "visualActions",
            )
        if self.settings.app_mode == "live" and t.get("responseToMessageId"):
            if not t["segments"] and not plan.get("learnerUpdate"):
                raise TeachingValidationError(
                    "missing_answer_assessment",
                    "Assess the current answer with learnerUpdate and a literal evidenceQuote. "
                    "Give feedback, then advance or explain the specific remaining gap.",
                    "learnerUpdate",
                )

            def normalize(text):
                return re.sub(r"[\W_]+", "", text.casefold())

            if plan.get("check") and any(
                normalize(plan["check"]) == normalize(m["check"])
                for m in s.messages
                if m.get("check")
            ):
                raise TeachingValidationError(
                    "repeated_check",
                    "Do not repeat a delivered check. Use the answer to advance, or ask a "
                    "different focused question about the remaining gap.",
                    "check",
                )
        return PreparedSegment(SegmentPlan.model_validate(plan), projected, aliases)

    def fail(self, s, t, code, message):
        t["status"], t["error"] = "failed", {"code": code, "message": message, "retryable": True}
        if s.active == t["id"]:
            s.active = None

    async def generate(self, s, t):
        try:
            context = self.context(s, t)
            try:
                reference = (
                    resolve_reference(t["question"], t["projected"]) if not t["segments"] else None
                )
            except Clarification as error:
                reference = None
                plan = SegmentPlan(narration=str(error), operations=[], isFinal=True)
            else:
                plan = None
            if reference:
                action, targets = reference
                labels = ", ".join(
                    (o.get("semantic") or {}).get("label", o["id"]) for o in targets[:2]
                )[:250]
                operations = (
                    []
                    if action == "explain"
                    else [
                        {
                            "type": "erase_object" if action == "remove" else "highlight_object",
                            "commandId": uid(),
                            "objectId": o["id"],
                            **({"active": True} if action == "highlight" else {}),
                        }
                        for o in targets
                    ]
                )
                plan = SegmentPlan(
                    narration={
                        "en": f"Let's focus on {labels} so we can address your question. ",
                        "hi": f"{labels} पर ध्यान दें ताकि आपका सवाल समझ सकें। ",
                        "hinglish": f"{labels} par dhyaan dein taaki aapka doubt samajh sakein. ",
                    }[context["language"]]
                    + (
                        "A subtree follows validated parent-child links."
                        if "subtree" in t["question"]
                        else "A binary tree node can have at most two children."
                        if (targets[0].get("semantic") or {}).get("role") == "tree_node"
                        else (
                            "This is an existing object in the current lesson; its "
                            "identity is preserved."
                        )
                    ),
                    operations=operations,
                    referencedObjectIds=[o["id"] for o in targets],
                    isFinal=True,
                )
                if action == "explain" and self.settings.app_mode == "live":
                    context["resolvedReferenceIds"] = [o["id"] for o in targets]
                    plan = None
            trusted = reference is not None
            if plan is None and self.settings.app_mode == "fixture":
                plan = fixture_plan(context)
            if plan is None:
                prepared = await asyncio.wait_for(
                    asyncio.to_thread(
                        self.planner.next,
                        context,
                        lambda p: self.prepare(p, s, t),
                        **(
                            {"board": deepcopy(s.board)}
                            if isinstance(self.planner, OpenRouterPlanner)
                            else {}
                        ),
                    ),
                    timeout=55,
                )
                plan, projected = prepared
            else:
                plan = annotate_fixture(plan, context)
                validate_teaching(plan, context)
                prepared = self.prepare(plan, s, t, trusted=trusted)
                plan, projected = prepared
            async with s.lock:
                if self.sessions.get(s.id) is not s or s.active != t["id"] or s.epoch != t["epoch"]:
                    return
                if self.clock() - t["started"] > 240:
                    raise ValueError("Turn exceeded deadline")
                segment = TextSegment(
                    **plan_payload(plan),
                    segmentId=uid(),
                    index=len(t["segments"]),
                    lessonId=plan.lesson.lessonId,
                    turnId=t["id"],
                )
                t["lesson"] = plan.lesson.model_dump()
                t["segments"].append(plan_payload(segment))
                t.setdefault("visualBindings", {})[segment.segmentId] = getattr(
                    prepared, "visual_bindings", {}
                )
                t["projected"] = projected
                t["operations"] += len(plan.operations)
                if plan.isFinal:
                    t["status"] = "complete"
        except asyncio.CancelledError:
            raise
        except ProviderFailure as error:
            self.fail(s, t, error.code, str(error))
        except TimeoutError:
            self.fail(
                s, t, "generation_timeout", "Teaching generation timed out. Retry the question."
            )
        except ValueError as error:
            feedback = repair_feedback(error)
            logger.warning(
                "teaching_rejected stage=context code=%s path=%s",
                feedback["code"],
                feedback["path"],
            )
            self.fail(s, t, feedback["code"], feedback["hint"])
        except Exception:
            logger.error("teaching_failed stage=session code=teaching_internal_error")
            self.fail(
                s,
                t,
                "teaching_internal_error",
                (
                    "The segment could not be validated within its limits. "
                    "Start a new question/session."
                ),
            )
        finally:
            self.jobs -= 1

    async def deliver(self, sid, body):
        s = self.get(sid)
        async with s.lock:
            if (prior := self.replay(s, body, "delivery")) is not None:
                return prior
            t = s.turns.get(body.turnId)
            if not t or s.active != body.turnId or body.epoch != s.epoch:
                raise SessionError(409, "stale_turn", "Text delivery belongs to an inactive turn.")
            if body.segmentIndex != t["ack"] + 1 or body.segmentIndex >= len(t["segments"]):
                raise SessionError(
                    409, "delivery_order", "Deliver the next ready text segment in order."
                )
            segment = t["segments"][body.segmentIndex]
            if not segment["isFinal"] and self.jobs >= 2:
                raise SessionError(
                    429, "generation_limit", "Segment capacity reached. Retry this delivery."
                )
            ops = segment["operations"]
            board = execute_commands(s.board, ops) if ops else s.board
            if segment.get("layout"):
                board = BoardDocument.model_validate(
                    {**board, "layout": segment["layout"]}
                ).model_dump(exclude_unset=True)
            update = segment["learnerUpdate"]
            if update:
                previous = s.concepts.get(update["conceptId"])
                evidence = previous["evidenceMessageIds"] if previous else []
                s.concepts[update["conceptId"]] = {
                    "conceptId": update["conceptId"],
                    "understanding": update["understanding"],
                    "weakConcept": update["understanding"] != "demonstrated",
                    "misconception": update["misconception"],
                    "evidenceMessageIds": [*evidence, update["evidenceMessageId"]],
                    "description": update.get("description"),
                    "assessment": "model_hypothesis"
                    if update.get("evidenceQuote")
                    else "scripted_rubric",
                }
                s.learner_revision += 1
            bindings = t.get("visualBindings", {}).get(segment["segmentId"], {})
            if bindings:
                s.visual_keys.setdefault(segment["lessonId"], {}).update(bindings)
            s.board, t["ack"] = board, body.segmentIndex
            s.lesson = segment["lesson"]
            if t.get("responseToMessageId") == s.pending_check:
                s.pending_check = None
            delivered_text = segment["narration"]
            if segment["check"] and "?" not in delivered_text and "？" not in delivered_text:
                delivered_text += "\nCheck: " + segment["check"]
            tutor_id = uid()
            s.messages.append(
                {
                    "id": tutor_id,
                    "role": "tutor",
                    "turnId": t["id"],
                    "text": delivered_text,
                    "check": segment["check"],
                    "sourceReferences": segment["sourceReferences"],
                }
            )
            if segment["check"]:
                s.pending_check = tutor_id
            elif segment["isFinal"]:
                s.pending_check = None
            if segment["isFinal"]:
                s.active = None
            else:
                self.schedule(s, t)
            s.touched = self.clock()
            return self.remember(s, body, "delivery", self.view(s))
