"""Aligned segment events; media duration is checked separately after browser decode."""

from typing import Annotated, Literal

from pydantic import Field, model_validator

from app.schemas.board import DrawingCommand, Identifier, StrictModel

Seconds = Annotated[float, Field(ge=0, le=60, allow_inf_nan=False)]


class DrawingEvent(StrictModel):
    actionId: Identifier
    objectId: Identifier | None
    operationIndex: Annotated[int, Field(ge=0, le=29)]
    startTimeSeconds: Seconds
    durationSeconds: Annotated[float, Field(ge=0, le=4, allow_inf_nan=False)]
    command: DrawingCommand

    @model_validator(mode="after")
    def identity(self):
        if self.actionId != self.command.commandId:
            raise ValueError("Event action must match command identity")
        expected = getattr(self.command, "objectId", getattr(self.command, "id", None))
        if self.objectId != expected:
            raise ValueError("Event object must match command target")
        if self.command.type != "clear_board" and self.objectId is None:
            raise ValueError("Synchronized operations require persistent object IDs")
        return self


class DrawingTimeline(StrictModel):
    protocolVersion: Literal["timeline.v1"] = "timeline.v1"
    durationSeconds: Seconds
    events: Annotated[list[DrawingEvent], Field(max_length=30)]

    @model_validator(mode="after")
    def ordered(self):
        if [event.operationIndex for event in self.events] != list(range(len(self.events))):
            raise ValueError("Timeline must preserve complete operation order")
        if len({event.actionId for event in self.events}) != len(self.events):
            raise ValueError("Timeline action IDs must be unique")
        starts = [event.startTimeSeconds for event in self.events]
        if starts != sorted(starts):
            raise ValueError("Cue times must preserve command dependency order")
        if any(
            event.startTimeSeconds + event.durationSeconds > self.durationSeconds + 1e-9
            for event in self.events
        ):
            raise ValueError("Event extends past aligned speech")
        return self
