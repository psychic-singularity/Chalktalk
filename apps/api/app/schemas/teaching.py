"""M2 text delivery contracts; no audio timing or playback claims."""

from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator

from app.narration import phrase_span
from app.schemas.board import (
    BoardDocument,
    BoardObject,
    DrawingCommand,
    Identifier,
    LayoutMetadata,
    StrictModel,
)

Language = Literal["en", "hi", "hinglish"]
Revision = Annotated[int, Field(ge=0)]
RequestId = Annotated[
    str, Field(pattern=r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
]


class Preferences(StrictModel):
    language: Language = "hinglish"
    pace: Literal["slow", "normal", "fast"] = "normal"
    captionsEnabled: bool = True
    proficiency: Literal["unspecified", "beginner", "intermediate", "advanced"] = "unspecified"
    academicTerminologyLanguage: Literal["en"] = "en"


class Lesson(StrictModel):
    lessonId: Identifier
    topic: Annotated[str, Field(min_length=1, max_length=160)]
    learningObjectives: Annotated[
        list[Annotated[str, Field(min_length=1, max_length=200)]], Field(min_length=1, max_length=6)
    ]
    outline: (
        Annotated[list[Annotated[str, Field(min_length=1, max_length=160)]], Field(max_length=8)]
        | None
    ) = None


class SourceReference(StrictModel):
    documentId: Identifier
    page: Annotated[int, Field(ge=1, le=100)]
    chunkId: Identifier


class DocumentExcerpt(SourceReference):
    text: Annotated[str, Field(min_length=1, max_length=2000)]


class NarrationCue(StrictModel):
    cueId: Identifier
    phrase: Annotated[str, Field(min_length=1, max_length=600)]
    occurrence: Annotated[int, Field(ge=1, le=20)] = 1
    edge: Literal["start", "end"] = "start"
    operationIndices: Annotated[
        list[Annotated[int, Field(ge=0, le=29)]], Field(min_length=1, max_length=30)
    ]


class CreateSession(Preferences):
    requestId: RequestId


class Question(StrictModel):
    requestId: RequestId
    baseRevision: Revision
    question: Annotated[str, Field(min_length=1, max_length=2000)]
    topic: Annotated[str, Field(min_length=1, max_length=160)] | None = None
    responseToMessageId: Identifier | None = None
    intent: Literal["auto", "question", "answer"] = "auto"
    documentContext: Annotated[list[DocumentExcerpt], Field(max_length=5)] = []

    @field_validator("question")
    @classmethod
    def nonblank(cls, value):
        if not value.strip():
            raise ValueError("Question must contain text")
        return value


class Delivery(StrictModel):
    requestId: RequestId
    baseRevision: Revision
    turnId: Identifier
    epoch: Revision
    segmentIndex: Annotated[int, Field(ge=0, le=7)]


class Prefetch(StrictModel):
    epoch: Revision
    segmentIndex: Annotated[int, Field(ge=0, le=7)]


class PlaybackCursor(StrictModel):
    segmentIndex: Annotated[int, Field(ge=0, le=7)]
    playbackId: Identifier
    audioPositionSeconds: Annotated[float, Field(ge=0, le=60, allow_inf_nan=False)]
    appliedOperationCount: Annotated[int, Field(ge=0, le=30)]


class Interrupt(StrictModel):
    requestId: RequestId
    baseRevision: Revision
    turnId: Identifier | None
    epoch: Revision
    cursor: PlaybackCursor | None = None
    pendingRequestId: RequestId | None = None
    listening: bool = False


class Resume(StrictModel):
    requestId: RequestId
    baseRevision: Revision
    epoch: Revision


class InterruptedPosition(StrictModel):
    turnId: Identifier
    segmentIndex: Annotated[int, Field(ge=0, le=7)] | None = None
    audioPositionSeconds: Annotated[float, Field(ge=0, le=60, allow_inf_nan=False)] = 0
    appliedOperationCount: Annotated[int, Field(ge=0, le=30)] = 0


class ChangePreferences(Preferences):
    requestId: RequestId
    baseRevision: Revision


class LearnerUpdate(StrictModel):
    conceptId: Identifier
    understanding: Literal["unknown", "developing", "demonstrated"]
    misconception: Literal["suspected", "addressed", "dismissed"] | None
    evidenceMessageId: Identifier
    evidenceQuote: Annotated[str, Field(min_length=1, max_length=500)] | None = None
    description: Annotated[str, Field(min_length=1, max_length=300)] | None = None


class Concept(StrictModel):
    conceptId: Identifier
    understanding: Literal["unknown", "developing", "demonstrated"]
    weakConcept: bool
    misconception: Literal["suspected", "addressed", "dismissed"] | None
    evidenceMessageIds: Annotated[list[Identifier], Field(max_length=200)]
    description: Annotated[str, Field(max_length=300)] | None = None
    assessment: Literal["scripted_rubric", "model_hypothesis"] = "scripted_rubric"


class TeachingStep(StrictModel):
    conceptId: Identifier
    prerequisiteConceptIds: Annotated[list[Identifier], Field(max_length=8)] = []
    visualPurpose: Annotated[str, Field(min_length=1, max_length=300)]


class TeachingFocus(StrictModel):
    conceptId: Identifier
    prerequisiteConceptIds: Annotated[list[Identifier], Field(max_length=8)] = []
    goal: Annotated[str, Field(min_length=1, max_length=300)]
    review: bool = False


class SegmentPlan(StrictModel):
    protocolVersion: Literal["1.0"] = "1.0"
    narration: Annotated[str, Field(min_length=1, max_length=600)]
    operations: Annotated[list[DrawingCommand], Field(max_length=30)]
    isFinal: bool
    check: Annotated[str, Field(max_length=200)] | None = None
    learnerUpdate: LearnerUpdate | None = None
    lesson: Lesson | None = None
    cues: Annotated[list[NarrationCue], Field(max_length=30)] = []
    referencedObjectIds: Annotated[list[Identifier], Field(max_length=100)] = []
    sourceReferences: Annotated[list[SourceReference], Field(max_length=5)] = []
    continuation: Literal["continue", "awaiting_answer", "complete"] | None = None
    layout: LayoutMetadata | None = None
    teaching: TeachingStep | None = None

    @model_validator(mode="after")
    def check_cues(self):
        keys = [cue.cueId for cue in self.cues]
        indices = [index for cue in self.cues for index in cue.operationIndices]
        if len(keys) != len(set(keys)) or len(indices) != len(set(indices)):
            raise ValueError("Cue IDs and operation assignments must be unique")
        if self.cues and indices != list(range(len(self.operations))):
            raise ValueError("Cues must cover each operation exactly once")
        for cue in self.cues:
            phrase_span(self.narration, cue.phrase, cue.occurrence)
        if self.teaching and (
            not self.teaching.visualPurpose.strip()
            or self.teaching.visualPurpose not in self.narration
        ):
            raise ValueError("Visual purpose must be an exact nonblank span of narration")
        if len(set(self.referencedObjectIds)) != len(self.referencedObjectIds):
            raise ValueError("Object references must be unique")
        if self.continuation and (self.continuation == "continue") == self.isFinal:
            raise ValueError("Continuation conflicts with segment completion")
        if self.continuation == "awaiting_answer" and not self.check:
            raise ValueError("Awaiting answer requires a comprehension question")
        return self

    @field_validator("narration")
    @classmethod
    def plain_text(cls, value):
        if not value.strip() or "<" in value or ">" in value:
            raise ValueError("Narration must be plain nonblank text")
        return value


class TextSegment(SegmentPlan):
    segmentId: Identifier
    index: Annotated[int, Field(ge=0, le=7)]
    lessonId: Identifier | None = None
    turnId: Identifier | None = None


class Message(StrictModel):
    id: Identifier
    role: Literal["student", "tutor"]
    turnId: Identifier
    text: Annotated[str, Field(max_length=2000)]
    check: Annotated[str, Field(max_length=200)] | None = None
    sourceReferences: Annotated[list[SourceReference], Field(max_length=5)] = []
    interrupted: bool = False


class TeachingError(StrictModel):
    code: str
    message: str
    retryable: bool


class SegmentTiming(StrictModel):
    segmentIndex: Annotated[int, Field(ge=0, le=7)]
    generationMs: Annotated[float, Field(ge=0, le=120000, allow_inf_nan=False)]
    llmMs: Annotated[float, Field(ge=0, le=120000, allow_inf_nan=False)] | None
    prefetched: bool
    outcome: Literal["ready", "failed"]


class TurnView(StrictModel):
    protocolVersion: Literal["1.0"] = "1.0"
    turnId: Identifier
    epoch: Revision
    mode: Literal["fixture", "live"]
    status: Literal["generating", "complete", "failed", "interrupted"]
    segments: Annotated[list[TextSegment], Field(max_length=8)]
    acknowledgedIndex: Annotated[int, Field(ge=-1, le=7)]
    hasMore: bool
    error: TeachingError | None
    lesson: Lesson | None = None
    preparingIndex: Annotated[int, Field(ge=0, le=7)] | None = None
    timings: Annotated[list[SegmentTiming], Field(max_length=8)] = []


class SessionView(Preferences):
    protocolVersion: Literal["1.0"] = "1.0"
    id: Identifier
    epoch: Revision
    boardRevision: Revision
    learnerRevision: Revision
    activeTurnId: Identifier | None
    pendingCheckId: Identifier | None = None
    expiresAt: str
    mode: Literal["fixture", "live"]
    board: BoardDocument
    messages: Annotated[list[Message], Field(max_length=400)]
    concepts: Annotated[list[Concept], Field(max_length=20)]
    lesson: Lesson | None = None
    state: Literal[
        "IDLE", "LISTENING", "THINKING", "TEACHING", "INTERRUPTED", "ERROR", "COMPLETED"
    ] = "IDLE"
    currentTurnId: Identifier | None = None
    resumeAvailable: bool = False
    interruption: InterruptedPosition | None = None


class LessonUpdate(StrictModel):
    session: SessionView
    turn: TurnView

    @model_validator(mode="after")
    def consistent_scope(self):
        if (
            self.session.epoch != self.turn.epoch
            or self.session.mode != self.turn.mode
            or self.session.activeTurnId not in {None, self.turn.turnId}
        ):
            raise ValueError("Lesson update must describe one current session/turn scope")
        return self


class SceneContext(StrictModel):
    revision: Revision
    objects: Annotated[list[BoardObject], Field(max_length=100)]
    # Reuse the canonical snapshot's layout definition through a typed projection.
    layout: LayoutMetadata | None = None


class CompletedSegment(StrictModel):
    segmentId: Identifier
    turnId: Identifier
    narration: Annotated[str, Field(max_length=600)]
    check: Annotated[str, Field(max_length=200)] | None = None
    lessonId: Identifier | None = None
    teaching: TeachingStep | None = None


class TeachingContext(Preferences):
    lesson: Lesson
    turnId: Identifier
    topic: Annotated[str, Field(min_length=1, max_length=160)]
    question: Annotated[str, Field(min_length=1, max_length=2000)]
    studentMessageId: Identifier
    responseToMessageId: Identifier | None
    segmentIndex: Annotated[int, Field(ge=0, le=7)]
    remainingSegments: Annotated[int, Field(ge=1, le=8)]
    board: SceneContext
    messages: Annotated[list[Message], Field(max_length=54)]
    completedSegments: Annotated[list[CompletedSegment], Field(max_length=48)]
    concepts: Annotated[list[Concept], Field(max_length=20)]
    documentContext: Annotated[list[DocumentExcerpt], Field(max_length=5)]
    drawingCommandSchema: dict
    commandExamples: Annotated[list[DrawingCommand], Field(max_length=30)]
    glossary: Annotated[list[str], Field(max_length=20)]
    summary: dict
    resolvedReferenceIds: Annotated[list[Identifier], Field(max_length=30)] = []
    introducedConceptIds: Annotated[list[Identifier], Field(max_length=32)] = []
    teachingFocus: TeachingFocus | None = None
