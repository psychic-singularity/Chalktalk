"""Compile narration cues using original provider alignment, never estimated timing."""

import unicodedata

from app.board.reducer import execute_commands
from app.narration import phrase_span
from app.schemas.board import BoardDocument
from app.schemas.speech import CharacterAlignment
from app.schemas.teaching import SegmentPlan
from app.schemas.timeline import DrawingEvent, DrawingTimeline


def validate_operations(segment: SegmentPlan, board: BoardDocument):
    if segment.operations and not segment.cues:
        raise ValueError("Drawing operations require narration cues")
    if segment.operations:
        identities = [command.commandId for command in segment.operations]
        if len(set(identities)) != len(identities):
            raise ValueError("Timeline action IDs must be unique")
        applied = {command.commandId for command in board.appliedCommands}
        if applied.intersection(identities):
            raise ValueError("Timeline actions must not already belong to the snapshot")
        for command in segment.operations:
            if hasattr(command, "id") and command.id is None:
                raise ValueError("Synchronized create operations require persistent object IDs")
        # Validates all references/revisions and IDs before requesting paid audio.
        execute_commands(
            board.model_dump(exclude_unset=True),
            [command.model_dump(exclude_unset=True) for command in segment.operations],
        )


def generate_timeline(
    segment: SegmentPlan, alignment: CharacterAlignment, board: BoardDocument
) -> DrawingTimeline:
    validate_operations(segment, board)
    spoken = "".join(alignment.characters)
    # Original alignment may use grapheme clusters or canonically equivalent text.
    # Normalized speech (e.g. '12' -> 'twelve') needs an explicit span map; reject it.
    if unicodedata.normalize("NFD", spoken) != unicodedata.normalize("NFD", segment.narration):
        raise ValueError("Original alignment does not match narration")
    starts, ends = [], []
    for text, start, end in zip(
        alignment.characters,
        alignment.character_start_times_seconds,
        alignment.character_end_times_seconds,
        strict=True,
    ):
        starts.extend([start] * len(text))
        ends.extend([end] * len(text))
    duration = alignment.character_end_times_seconds[-1]
    events = []
    for cue in segment.cues:
        first, last = phrase_span(spoken, cue.phrase, cue.occurrence)
        timestamp = starts[first] if cue.edge == "start" else ends[last - 1]
        for index in cue.operationIndices:
            command = segment.operations[index]
            object_id = getattr(command, "objectId", getattr(command, "id", None))
            seconds = (getattr(command, "durationMs", None) or 0) / 1000
            if hasattr(command, "durationMs") and command.durationMs is None:
                seconds = 0.7
            # Late anchors and end anchors finish by the final aligned character.
            seconds = min(seconds, max(0, duration - timestamp))
            events.append(
                DrawingEvent(
                    actionId=command.commandId,
                    objectId=object_id,
                    operationIndex=index,
                    startTimeSeconds=timestamp,
                    durationSeconds=seconds,
                    command=command,
                )
            )
    return DrawingTimeline(durationSeconds=duration, events=events)
