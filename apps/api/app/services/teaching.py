"""Single-process bounded M2 sessions with immutable text segment manifests."""

import asyncio
import json
import logging
import re
import time
from copy import deepcopy
from dataclasses import asdict, dataclass, field, replace
from datetime import UTC, datetime
from uuid import uuid4

from app.board.reducer import CREATE_TYPES, canonical, empty_board, execute_commands, prune_layout
from app.providers.openrouter import OpenRouterPlanner
from app.providers.teaching import GeminiPlanner, ProviderFailure, fixture_plan, repair_feedback
from app.providers.teaching_examples import lesson_for_question
from app.schemas.board import BoardDocument, LayoutMetadata, command_adapter
from app.schemas.teaching import (
    LearnerUpdate,
    Lesson,
    Question,
    SegmentPlan,
    SessionView,
    TeachingContext,
    TextSegment,
    TurnView,
)
from app.services.graph_facts import traversal_previews
from app.services.references import Clarification, resolve_reference
from app.services.semantic_graph import graph_context
from app.services.teaching_diagnostics import trace_event
from app.services.teaching_quality import (
    TeachingValidationError,
    academic_terms,
    annotate_fixture,
    available_concepts,
    is_contextual_doubt,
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
    state: str = "IDLE"
    current_turn: str | None = None
    interruption: dict | None = None
    resume_context: dict | None = None
    cancelled_requests: set = field(default_factory=set)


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
        self.workers = set()
        self.job_info = {}
        self.closing = False
        self.jobs = 0
        self.create_lock = asyncio.Lock()

    def cleanup(self):
        now = self.clock()
        for sid, session in list(self.sessions.items()):
            if now - session.touched >= 3600:
                for turn in session.turns.values():
                    for speech_task in turn.get("speechTasks", set()):
                        speech_task.cancel()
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
        self.closing = True
        for session in self.sessions.values():
            for turn in session.turns.values():
                for speech_task in turn.get("speechTasks", set()):
                    speech_task.cancel()
        for task in self.tasks:
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)
        await asyncio.gather(*self.workers, return_exceptions=True)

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
                "state": s.state,
                "currentTurnId": s.current_turn,
                "resumeAvailable": s.resume_context is not None,
                "interruption": s.interruption,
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
                "preparingIndex": t.get("generatingIndex")
                if not t.get("generationWaiting")
                else len(t["segments"]),
                "timings": t.get("timings", []),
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

    async def question(self, sid, body, *, resuming=None):
        s = self.get(sid)
        async with s.lock:
            if body.requestId in s.cancelled_requests:
                raise SessionError(409, "question_cancelled", "This question was interrupted.")
            if (prior := self.replay(s, body, "question")) is not None:
                trace_event(
                    self.settings,
                    "question_replayed",
                    request_id=body.requestId,
                    turn_id=prior["turnId"],
                )
                return prior
            if s.active:
                raise SessionError(
                    409, "active_turn", "Finish text delivery before asking another question."
                )
            if len(s.turns) >= 100 or len(s.messages) > 390:
                raise SessionError(
                    429, "history_limit", "Start a new session; history limit reached."
                )
            if self.jobs >= 2 and s.resume_context is None:
                raise SessionError(
                    429, "generation_limit", "Two segments are being prepared. Retry shortly."
                )
            next_lesson = (
                deepcopy(resuming["lesson"])
                if resuming
                else lesson_for_question(
                    body.topic or body.question, s.lesson, uid, explicit=body.topic is not None
                )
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
                "interruptionContext": deepcopy(s.resume_context),
                "resuming": resuming is not None,
                "resumeEpoch": resuming.get("resumeEpoch") if resuming else None,
            }
            s.turns[tid], s.active = t, tid
            trace_event(
                self.settings,
                "question_accepted",
                request_id=body.requestId,
                turn_id=tid,
                question_id=message["id"],
            )
            s.current_turn, s.state = tid, "THINKING"
            self.schedule(s, t)
            return self.remember(s, body, "question", self.turn_view(s, tid))

    def schedule(self, s, t, *, speculative=False, prospective=True):
        if t.get("generationTask") is not None or self.closing:
            return
        if self.jobs >= 2:
            if speculative:
                raise SessionError(429, "generation_limit", "Teaching preparation is busy.")
            t["generationWaiting"] = True
            return
        t["generationWaiting"] = False
        source = None
        if speculative and prospective:
            current = t["segments"][-1]
            shadow_turn = {**t, "segments": deepcopy(t["segments"]), "_prospective": current}
            visual_keys = deepcopy(s.visual_keys)
            visual_keys.setdefault(current["lessonId"], {}).update(
                t.get("visualBindings", {}).get(current["segmentId"], {})
            )
            shadow = replace(
                s,
                board=deepcopy(t["projected"]),
                visual_keys=visual_keys,
                messages=deepcopy(s.messages),
                concepts=deepcopy(s.concepts),
                turns={**s.turns, t["id"]: shadow_turn},
            )
            source = shadow, shadow_turn
        self.jobs += 1
        task = asyncio.create_task(self.generate(s, t), name=s.id + ":" + t["id"])
        t["generatingIndex"] = len(t["segments"])
        t["generationTask"] = task
        self.job_info[task] = {
            "source": source,
            "prefetched": speculative,
            "worker": None,
            "index": len(t["segments"]),
            "started": time.perf_counter(),
        }
        self.tasks.add(task)
        task.add_done_callback(lambda finished: self.generation_done(s, t, finished))

    def generation_done(self, s, t, task):
        self.tasks.discard(task)
        job = self.job_info.pop(task)
        if t.get("generationTask") is task:
            t["generationTask"] = None
            t["generatingIndex"] = None
        worker = job["worker"]
        if worker is not None and not worker.done():
            # Cancelling to_thread cannot stop an accepted provider socket. Retain
            # admission until the actual bounded worker exits, even after timeout.
            worker.add_done_callback(lambda _: self.release_job())
        else:
            self.release_job()

    def release_job(self):
        self.jobs -= 1
        if self.closing:
            return
        for record in self.sessions.values():
            turn = record.turns.get(record.active)
            if self.jobs < 2 and turn and turn.get("generationWaiting"):
                self.schedule(record, turn)

    async def prefetch(self, sid, tid, body):
        s = self.get(sid)
        async with s.lock:
            t = self.prefetch_scope(s, tid, body)
            if body.segmentIndex != t["ack"] + 1:
                if t.get("prefetchFrom") == body.segmentIndex:
                    if (
                        body.segmentIndex == t["ack"]
                        and len(t["segments"]) == t["ack"] + 1
                        and not t.get("generationTask")
                        and not t.get("prefetchError")
                    ):
                        # An explicit playback restart can resume a continuation
                        # cancelled after its source segment was acknowledged.
                        self.schedule(s, t, speculative=True, prospective=False)
                    return self.turn_view(s, tid)
                raise SessionError(409, "prefetch_order", "Prepare only the next playback step.")
            if body.segmentIndex >= len(t["segments"]):
                raise SessionError(409, "prefetch_order", "The current segment is not ready.")
            current = t["segments"][body.segmentIndex]
            if current["isFinal"] or t.get("prefetchError"):
                return self.turn_view(s, tid)
            if len(t["segments"]) > body.segmentIndex + 1 or t.get("generationTask"):
                return self.turn_view(s, tid)
            t["prefetchFrom"] = body.segmentIndex
            self.schedule(s, t, speculative=True)
            return self.turn_view(s, tid)

    def prefetch_scope(self, s, tid, body):
        t = s.turns.get(tid)
        if not t or s.active != tid or s.epoch != body.epoch:
            raise SessionError(409, "stale_turn", "Preparation belongs to an inactive turn.")
        return t

    async def cancel_prefetch(self, sid, tid, body):
        s = self.get(sid)
        async with s.lock:
            t = self.prefetch_scope(s, tid, body)
            task = t.get("generationTask")
            job = self.job_info.get(task)
            if t.get("prefetchFrom") == body.segmentIndex and job and job["prefetched"]:
                task.cancel()
                t["generationTask"] = None
                t["generatingIndex"] = None
            return self.turn_view(s, tid)

    async def question_bundle(self, sid, body):
        result = await self.question(sid, body)
        s = self.get(sid)
        async with s.lock:
            return self.bundle_view(s, result["turnId"])

    async def delivery_bundle(self, sid, body):
        await self.deliver(sid, body)
        s = self.get(sid)
        async with s.lock:
            return self.bundle_view(s, body.turnId)

    def bundle_view(self, s, tid):
        t = s.turns[tid]
        if t["epoch"] != s.epoch or s.active not in {None, tid}:
            raise SessionError(409, "stale_turn", "Lesson response belongs to an older turn.")
        return {"session": self.view(s), "turn": self.turn_view(s, tid)}

    def playback_segment(self, scope):
        s = self.get(scope.sessionId)
        t = s.turns.get(scope.turnId)
        if not t or s.active != scope.turnId or s.epoch != scope.epoch:
            raise SessionError(409, "stale_playback", "Audio belongs to an inactive turn.")
        if not t["ack"] < scope.segmentIndex <= t["ack"] + 2:
            raise SessionError(
                409, "playback_order", "Audio must be current or one ready step ahead."
            )
        if scope.segmentIndex >= len(t["segments"]):
            raise SessionError(409, "segment_pending", "This teaching segment is not ready.")
        return s, t, t["segments"][scope.segmentIndex]

    async def validate_playback(self, body):
        if body.playbackScope is None:
            return
        s = self.get(body.playbackScope.sessionId)
        async with s.lock:
            s, t, segment = self.playback_segment(body.playbackScope)
            expected = {
                key: value
                for key, value in segment.items()
                if key not in {"segmentId", "index", "lessonId", "turnId"}
            }
            if canonical(plan_payload(body.segment)) != canonical(expected):
                raise SessionError(
                    422, "playback_plan", "Audio plan differs from the ready segment."
                )
            board = deepcopy(s.board)
            for prior in t["segments"][t["ack"] + 1 : body.playbackScope.segmentIndex]:
                if prior["operations"]:
                    board = execute_commands(board, prior["operations"])
                if prior.get("layout"):
                    board["layout"] = prior["layout"]
            if canonical(body.board.model_dump(exclude_unset=True)) != canonical(board):
                raise SessionError(
                    409, "playback_board", "Audio snapshot differs from its expected board."
                )
            return t

    async def register_playback(self, body, speech):
        if body.playbackScope is None:
            return speech
        s = self.get(body.playbackScope.sessionId)
        async with s.lock:
            _, t, segment = self.playback_segment(body.playbackScope)
            records = t.setdefault("playbacks", {})
            if len(records) >= 32:
                raise SessionError(
                    429, "playback_limit", "Audio replay limit reached for this turn."
                )
            if speech.timeline is None:
                raise SessionError(502, "timeline_missing", "Synchronized audio has no timeline.")
            token = uid()
            records[token] = {
                "index": segment["index"],
                "alignment": speech.alignment.model_dump(),
                "timeline": speech.timeline.model_dump(),
            }
            speech = speech.model_copy(deep=True)
            speech.playbackId = token
            return speech

    async def interrupt(self, sid, body):
        s = self.get(sid)
        async with s.lock:
            data = {"operation": "interrupt", **body.model_dump()}
            if body.requestId in s.requests:
                previous, response = s.requests[body.requestId]
                if previous != data:
                    raise SessionError(409, "request_reused", "Interruption request ID was reused.")
                return deepcopy(response)
            if len(s.requests) >= 500 or len(s.cancelled_requests) >= 500:
                raise SessionError(
                    429, "request_limit", "Start a new session; request limit reached."
                )
            tid, expected_epoch = body.turnId, body.epoch
            pending_cancel = None
            if tid is None and body.pendingRequestId:
                accepted = s.requests.get(body.pendingRequestId)
                if accepted:
                    request, result = accepted
                    if request["operation"] != "question":
                        raise SessionError(409, "stale_turn", "Pending request was not a question.")
                    tid = result["turnId"]
                    expected_epoch += 1
                else:
                    if s.active is not None or s.epoch != body.epoch:
                        raise SessionError(409, "stale_turn", "The pending question scope changed.")
                    pending_cancel = body.pendingRequestId
            t = s.turns.get(tid) if tid else None
            cursor = body.cursor
            acknowledged_race = bool(
                t
                and t["ack"] >= 0
                and (cursor is None or t["ack"] == cursor.segmentIndex)
                and any(
                    request["operation"] == "delivery"
                    and request["turnId"] == tid
                    and request["segmentIndex"] == t["ack"]
                    and request["baseRevision"] == body.baseRevision
                    for request, _ in s.requests.values()
                )
            )
            completed_race = bool(
                t
                and s.active is None
                and s.current_turn == tid
                and t["status"] == "complete"
                and acknowledged_race
            )
            if tid is not None and (
                not t or (s.active != tid and not completed_race) or s.epoch != expected_epoch
            ):
                raise SessionError(409, "stale_turn", "Interruption belongs to an inactive turn.")
            if tid is None and (s.active is not None or s.epoch != expected_epoch):
                raise SessionError(409, "stale_turn", "Refresh the current teaching session.")
            if body.baseRevision != s.board["revision"] and not acknowledged_race:
                raise SessionError(409, "revision_conflict", "Board changed before interruption.")
            position = None
            if t:
                applied_count, offset, index = 0, 0, None
                if cursor:
                    playback = t.get("playbacks", {}).get(cursor.playbackId)
                    if not playback or playback["index"] != cursor.segmentIndex:
                        raise SessionError(
                            409, "playback_missing", "Audio cursor is not registered to this step."
                        )
                    due = sum(
                        event["startTimeSeconds"] <= cursor.audioPositionSeconds
                        for event in playback["timeline"]["events"]
                    )
                    if due != cursor.appliedOperationCount:
                        raise SessionError(
                            422,
                            "interrupt_cursor",
                            "Drawing cursor differs from aligned audio time.",
                        )
                if cursor and not acknowledged_race:
                    index, offset = cursor.segmentIndex, cursor.audioPositionSeconds
                    if index != t["ack"] + 1:
                        raise SessionError(
                            409, "interrupt_order", "Interrupt the current playback step."
                        )
                    applied_count = due
                    segment = t["segments"][index]
                    operations = segment["operations"][:applied_count]
                    board = (
                        execute_commands(s.board, operations) if operations else deepcopy(s.board)
                    )
                    if segment.get("layout"):
                        board = BoardDocument.model_validate(
                            {**board, "layout": prune_layout(segment["layout"], board["objects"])}
                        ).model_dump(exclude_unset=True)
                    ids = {obj["id"] for obj in board["objects"]}
                    bindings = t.get("visualBindings", {}).get(segment["segmentId"], {})
                    for key, binding in bindings.items():
                        touches = [
                            i
                            for i, op in enumerate(segment["operations"])
                            if op.get("id", op.get("objectId")) in binding.ids
                        ]
                        if set(binding.ids).issubset(ids) and all(
                            i < applied_count for i in touches
                        ):
                            s.visual_keys.setdefault(segment["lessonId"], {})[key] = binding
                    s.board = board
                    # Only characters whose actual aligned end has played enter interrupted history.
                    alignment = playback["alignment"]
                    heard = "".join(
                        char
                        for char, end in zip(
                            alignment["characters"],
                            alignment["character_end_times_seconds"],
                            strict=True,
                        )
                        if end <= offset
                    ).strip()
                    if heard:
                        s.messages.append(
                            {
                                "id": uid(),
                                "role": "tutor",
                                "turnId": tid,
                                "text": heard,
                                "check": None,
                                "sourceReferences": [],
                                "interrupted": True,
                            }
                        )
                    s.lesson = segment["lesson"]
                elif cursor:
                    index, offset, applied_count = (
                        cursor.segmentIndex,
                        cursor.audioPositionSeconds,
                        cursor.appliedOperationCount,
                    )
                if not completed_race and (
                    s.resume_context is None
                    or not t.get("interruptionContext")
                    or t.get("resuming")
                ):
                    s.resume_context = {
                        "question": t["question"],
                        "lesson": deepcopy(t["lesson"]),
                        "turnId": tid,
                        "segmentIndex": index if index is not None else t["ack"] + 1,
                        "audioPositionSeconds": offset,
                        "appliedOperationCount": applied_count,
                        "documentContext": deepcopy(t.get("documentContext", [])),
                        "pendingPlan": deepcopy(
                            t["segments"][index if index is not None else t["ack"] + 1]
                        )
                        if (index if index is not None else t["ack"] + 1) < len(t["segments"])
                        else None,
                    }
                task = t.get("generationTask")
                if task:
                    task.cancel()
                for speech_task in t.get("speechTasks", set()):
                    speech_task.cancel()
                t["generationWaiting"] = False
                t["generationTask"], t["generatingIndex"] = None, None
                t["status"] = "interrupted"
                t["error"] = None
                # Lesson identity/topic are planning metadata, not delivered coverage.
                # Keep them even if interruption beat the very first ready segment.
                s.lesson = deepcopy(t["lesson"])
                position = {
                    "turnId": tid,
                    "segmentIndex": index,
                    "audioPositionSeconds": offset,
                    "appliedOperationCount": applied_count,
                }
            s.epoch += 1
            if pending_cancel:
                s.cancelled_requests.add(pending_cancel)
            s.active = None
            s.interruption = position
            s.state = "LISTENING" if body.listening else "INTERRUPTED"
            return self.remember(s, body, "interrupt", self.view(s))

    async def resume(self, sid, body):
        s = self.get(sid)
        async with s.lock:
            # The existing question request registry gives resume the same idempotency protection.
            accepted = s.requests.get(body.requestId)
            if accepted:
                request, result = accepted
                previous_turn = s.turns.get(result.get("turnId"))
                if (
                    request.get("operation") != "question"
                    or previous_turn is None
                    or previous_turn.get("resumeEpoch") != body.epoch
                    or request.get("baseRevision") != body.baseRevision
                ):
                    raise SessionError(409, "request_reused", "Resume request ID was reused.")
                return self.bundle_view(s, result["turnId"])
            if s.active or s.epoch != body.epoch or s.board["revision"] != body.baseRevision:
                raise SessionError(
                    409, "resume_scope", "Finish the current answer before resuming the lesson."
                )
            context = deepcopy(s.resume_context)
            if context is None:
                raise SessionError(
                    409, "resume_missing", "There is no interrupted lesson to resume."
                )
            context["resumeEpoch"] = body.epoch
        result = await self.question(
            sid,
            Question(
                requestId=body.requestId,
                baseRevision=body.baseRevision,
                question=context["question"],
                topic=context["lesson"]["topic"],
                intent="question",
                documentContext=context["documentContext"],
            ),
            resuming=context,
        )
        async with s.lock:
            return self.bundle_view(s, result["turnId"])

    def context(self, s, t):
        # Canonical contexts contain delivered state. Explicit prefetch uses a
        # private, labeled prospective board; completed history/evidence stay real.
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
        prospective = t.get("_prospective")
        prospective_concepts = (
            [prospective["teaching"]["conceptId"]]
            if prospective and prospective.get("teaching")
            else []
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
            "teachingFocus": teaching_focus(lesson["topic"], introduced + prospective_concepts),
            "messages": history,
            "summary": {
                "interruptedLesson": {
                    key: deepcopy(value)
                    for key, value in (t.get("interruptionContext") or {}).items()
                    if key not in {"pendingPlan", "documentContext"}
                }
                or None,
                "resumingLesson": t.get("resuming", False),
                **(
                    {"fixtureResume": deepcopy(t["interruptionContext"])}
                    if self.settings.app_mode == "fixture" and t.get("resuming")
                    else {}
                ),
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
                **(
                    {
                        "prospectivePlayback": {
                            "segmentId": prospective["segmentId"],
                            "index": prospective["index"],
                            "narration": prospective["narration"],
                            "teaching": prospective.get("teaching"),
                        },
                        "prospectiveConceptIds": prospective_concepts,
                        "projectionNote": "Board/catalog are the expected state AFTER this pending "
                        "segment finishes. Generate only its conditional continuation. "
                        "No pending narration is delivered coverage or learner evidence.",
                    }
                    if prospective
                    else {}
                ),
            },
            "concepts": list(s.concepts.values()),
            "glossary": academic_terms(lesson["topic"]),
            "drawingCommandSchema": DRAWING_SCHEMA,
            "commandExamples": fixture_plan(
                {"language": "en", "question": "pythagoras", "segmentIndex": 0}
            ).model_dump()["operations"][:1],
        }
        interrupted = t.get("interruptionContext") or {}
        step = (interrupted.get("pendingPlan") or {}).get("teaching")
        if (
            is_contextual_doubt(context)
            and step
            and interrupted.get("lesson", {}).get("lessonId") == lesson["lessonId"]
        ):
            # Clarification coverage/prefetch must not select the next curriculum step.
            context["teachingFocus"] = {
                "conceptId": step["conceptId"],
                "prerequisiteConceptIds": list(step.get("prerequisiteConceptIds", [])),
                "goal": "Clarify the interrupted step without advancing the lesson.",
                "review": step["conceptId"] in introduced,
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
            and plan["teaching"]["conceptId"] in available_concepts(self.context(s, t))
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
            s.state = "ERROR"

    async def generate(self, s, t):
        job = self.job_info.get(
            asyncio.current_task(),
            {
                "source": None,
                "prefetched": False,
                "worker": None,
                "index": len(t["segments"]),
                "started": time.perf_counter(),
            },
        )
        source_s, source_t = job["source"] or (s, t)
        llm_ms = None
        outcome = "failed"
        try:
            context = self.context(source_s, source_t)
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
                llm_started = time.perf_counter()
                worker = asyncio.create_task(
                    asyncio.to_thread(
                        self.planner.next,
                        context,
                        lambda p: self.prepare(p, source_s, source_t),
                        **(
                            {"board": deepcopy(source_s.board)}
                            if isinstance(self.planner, OpenRouterPlanner)
                            else {}
                        ),
                    )
                )
                job["worker"] = worker
                self.workers.add(worker)

                def worker_done(completed):
                    self.workers.discard(completed)
                    if not completed.cancelled():
                        completed.exception()  # Consume discarded late provider failures.

                worker.add_done_callback(worker_done)
                try:
                    prepared = await asyncio.wait_for(asyncio.shield(worker), timeout=55)
                finally:
                    llm_ms = (time.perf_counter() - llm_started) * 1000
                plan, projected = prepared
            else:
                plan = annotate_fixture(plan, context)
                validate_teaching(plan, context)
                prepared = self.prepare(plan, source_s, source_t, trusted=trusted)
                plan, projected = prepared
            async with s.lock:
                if self.sessions.get(s.id) is not s or s.active != t["id"] or s.epoch != t["epoch"]:
                    return
                if len(t["segments"]) != job["index"]:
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
                trace_event(
                    self.settings,
                    "segment_ready",
                    turn_id=t["id"],
                    question_id=t["student"],
                    segment_id=segment.segmentId,
                    segment_index=segment.index,
                )
                s.state = "TEACHING"
                t.setdefault("visualBindings", {})[segment.segmentId] = getattr(
                    prepared, "visual_bindings", {}
                )
                t["projected"] = projected
                t["operations"] += len(plan.operations)
                if plan.isFinal:
                    t["status"] = "complete"
                outcome = "ready"
        except asyncio.CancelledError:
            outcome = None
            raise
        except ProviderFailure as error:
            self.generation_failed(s, t, job, error.code, str(error))
        except TimeoutError:
            self.generation_failed(
                s,
                t,
                job,
                "generation_timeout",
                "Teaching generation timed out. Retry the question.",
            )
        except ValueError as error:
            feedback = repair_feedback(error)
            logger.warning(
                "teaching_rejected stage=context code=%s path=%s",
                feedback["code"],
                feedback["path"],
            )
            self.generation_failed(s, t, job, feedback["code"], feedback["hint"])
        except Exception:
            logger.error("teaching_failed stage=session code=teaching_internal_error")
            self.generation_failed(
                s,
                t,
                job,
                "teaching_internal_error",
                (
                    "The segment could not be validated within its limits. "
                    "Start a new question/session."
                ),
            )
        finally:
            elapsed = (time.perf_counter() - job["started"]) * 1000
            if outcome is not None:
                timing = {
                    "segmentIndex": job["index"],
                    "generationMs": elapsed,
                    "llmMs": llm_ms,
                    "prefetched": job["prefetched"],
                    "outcome": outcome,
                }
                previous = [
                    item for item in t.get("timings", []) if item["segmentIndex"] != job["index"]
                ]
                t["timings"] = [*previous, timing][-8:]
            logger.info(
                "pipeline stage=generation outcome=%s duration_ms=%.3f prefetched=%s",
                outcome or "cancelled",
                elapsed,
                job["prefetched"],
            )

    def generation_failed(self, s, t, job, code, message):
        if self.sessions.get(s.id) is not s or s.active != t["id"] or s.epoch != t["epoch"]:
            return
        if job["prefetched"] and t["ack"] < job["index"] - 1:
            t["prefetchError"] = {"code": code, "message": message}
        else:
            self.fail(s, t, code, message)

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
            trace_event(
                self.settings,
                "segment_delivered",
                request_id=body.requestId,
                turn_id=t["id"],
                segment_id=segment["segmentId"],
                segment_index=body.segmentIndex,
            )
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
                s.state = "IDLE" if segment["check"] else "COMPLETED"
                if t.get("resuming"):
                    s.resume_context = None
            elif t.get("prefetchError"):
                error = t["prefetchError"]
                self.fail(s, t, error["code"], error["message"])
            elif len(t["segments"]) == t["ack"] + 1:
                self.schedule(s, t)
            s.touched = self.clock()
            return self.remember(s, body, "delivery", self.view(s))
