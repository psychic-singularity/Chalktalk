import { z } from "zod";
import {
  drawingCommandSchema,
  isCreateCommand,
  type BoardDocument,
} from "../board/schema";
import { applyCommand } from "../board/reducer";

export const timelineEventSchema = z.strictObject({
  actionId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),
  objectId: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/)
    .nullable(),
  operationIndex: z.number().int().min(0).max(29),
  startTimeSeconds: z.number().finite().min(0).max(60),
  durationSeconds: z.number().finite().min(0).max(4),
  command: drawingCommandSchema,
});
export const timelineSchema = z
  .strictObject({
    protocolVersion: z.literal("timeline.v1").default("timeline.v1"),
    durationSeconds: z.number().finite().min(0).max(60),
    events: z.array(timelineEventSchema).max(30),
  })
  .superRefine((timeline, ctx) => {
    const actions = new Set<string>();
    const indices = new Set<number>();
    for (const [i, event] of timeline.events.entries()) {
      const command = event.command;
      const objectId = isCreateCommand(command)
        ? command.id
        : command.type === "clear_board"
          ? null
          : command.objectId;
      const previous = timeline.events[i - 1];
      if (
        actions.has(event.actionId) ||
        indices.has(event.operationIndex) ||
        event.operationIndex !== i ||
        event.actionId !== command.commandId ||
        event.objectId !== objectId ||
        (command.type !== "clear_board" && !event.objectId) ||
        event.startTimeSeconds + event.durationSeconds >
          timeline.durationSeconds + 1e-9 ||
        (previous &&
          (previous.startTimeSeconds > event.startTimeSeconds ||
            (previous.startTimeSeconds === event.startTimeSeconds &&
              previous.operationIndex >= event.operationIndex)))
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["events", i],
          message: "Invalid timeline identity, order or bounds",
        });
      }
      actions.add(event.actionId);
      indices.add(event.operationIndex);
    }
    if (timeline.events.some((e) => e.operationIndex >= timeline.events.length))
      ctx.addIssue({
        code: "custom",
        message: "Timeline operation indices must be contiguous",
      });
  });
export type DrawingTimeline = z.infer<typeof timelineSchema>;
export type TimelineEvent = DrawingTimeline["events"][number];

/** Prove the complete ordered replay before touching the visible board. */
export function validateTimeline(
  input: unknown,
  snapshot: BoardDocument,
): DrawingTimeline {
  const timeline = timelineSchema.parse(input);
  let projected = snapshot;
  for (const event of timeline.events) {
    if (projected.appliedCommands.some((c) => c.commandId === event.actionId))
      throw new Error("Timeline action already belongs to the snapshot");
    projected = applyCommand(projected, event.command).document;
  }
  return timeline;
}

export interface TimelineSink {
  advance(timeSeconds: number): void;
  seek(timeSeconds: number): void;
  finish(timeSeconds: number): void;
  dispose(): void;
  interrupt?(timeSeconds: number): void;
}
