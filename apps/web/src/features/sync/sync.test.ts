import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { emptyBoard } from "../board/reducer";
import { createBoardStore } from "../board/store";
import { boardDocumentSchema } from "../board/schema";
import { segmentPlanSchema } from "../session/schema";
import { BoardTimelineExecutor } from "./executor";
import { MediaTimelineScheduler, type FrameDriver } from "./scheduler";
import {
  timelineSchema,
  validateTimeline,
  type DrawingTimeline,
} from "./timeline";
import { normalizePhrase, hasPhrase } from "./narration";
import { timingFixturePlan } from "./circle-fixture";

const fixture = JSON.parse(
  readFileSync(resolve(process.cwd(), "../../fixtures/timeline.json"), "utf8"),
);
class Clock extends EventTarget {
  currentTime = 0;
  duration = 4;
  paused = true;
  seeking = false;
  emit(name: string) {
    this.dispatchEvent(new Event(name));
  }
}
class Frames implements FrameDriver {
  next = 0;
  callbacks = new Map<number, () => void>();
  request(callback: () => void) {
    const id = ++this.next;
    this.callbacks.set(id, callback);
    return id;
  }
  cancel(id: number) {
    this.callbacks.delete(id);
  }
  step() {
    const callbacks = [...this.callbacks.values()];
    this.callbacks.clear();
    callbacks.forEach((callback) => callback());
  }
}
function setup(timeline?: DrawingTimeline) {
  const source = timeline ?? timelineSchema.parse(fixture.valid[0]);
  const board = createBoardStore(),
    clock = new Clock(),
    frames = new Frames();
  clock.duration = source.durationSeconds;
  const executor = new BoardTimelineExecutor(emptyBoard(), source, board);
  const scheduler = new MediaTimelineScheduler(
    clock as unknown as HTMLAudioElement,
    source,
    executor,
    frames,
  );
  const tick = (time: number) => {
    clock.currentTime = time;
    frames.step();
  };
  const seek = (time: number) => {
    clock.seeking = true;
    clock.emit("seeking");
    clock.currentTime = time;
    clock.seeking = false;
    clock.emit("seeked");
  };
  const play = () => {
    clock.paused = false;
    clock.emit("playing");
  };
  return {
    source,
    board,
    clock,
    frames,
    scheduler,
    executor,
    tick,
    seek,
    play,
  };
}

it.each([
  { duration: 12.864, currentTime: 12.863855 },
  { duration: 14.769, currentTime: 14.767891 },
])(
  "finishes endpoint events exactly once for reported small duration discrepancy ($currentTime s vs $duration s)",
  ({ duration, currentTime }) => {
    const timeline = timelineSchema.parse(fixture.valid[0]);
    timeline.durationSeconds = duration;
    const last = timeline.events.at(-1)!;
    last.startTimeSeconds = duration;
    last.durationSeconds = 0;
    const s = setup(timeline);
    s.clock.currentTime = currentTime;
    s.scheduler.finish();
    expect(s.board.getState().document.appliedCommands).toHaveLength(
      timeline.events.length,
    );
    expect(
      Object.values(s.board.getState().progress).every((value) => value === 1),
    ).toBe(true);
    s.scheduler.finish();
    expect(s.board.getState().document.appliedCommands).toHaveLength(
      timeline.events.length,
    );
    s.scheduler.dispose();
  },
);

it("still rejects playback ending more than 5 ms before the timeline", () => {
  const s = setup();
  s.clock.currentTime = s.source.durationSeconds - 0.0051;
  expect(() => s.scheduler.finish()).toThrow("Audio ended before");
  s.scheduler.dispose();
});

it("agrees with Pydantic timeline envelopes and replays the entire board before playback", () => {
  fixture.valid.forEach((input: unknown) =>
    expect(timelineSchema.safeParse(input).success).toBe(true),
  );
  fixture.invalid.forEach((input: unknown) =>
    expect(timelineSchema.safeParse(input).success).toBe(false),
  );
  validateTimeline(fixture.valid[0], boardDocumentSchema.parse(fixture.board));
  const broken = structuredClone(fixture.valid[0]);
  broken.events[0].command.id = undefined;
  expect(() => validateTimeline(broken, emptyBoard())).toThrow();
});

it("normalizes Unicode, punctuation and repeated phrase occurrences without stripping Hindi marks", () => {
  const phrases = JSON.parse(
    readFileSync(
      resolve(process.cwd(), "../../fixtures/narration.json"),
      "utf8",
    ),
  );
  phrases.valid.forEach(
    (entry: {
      narration: string;
      phrase: string;
      occurrence: number;
      normalized: string;
    }) => {
      expect(normalizePhrase(entry.narration)).toBe(entry.normalized);
      expect(hasPhrase(entry.narration, entry.phrase, entry.occurrence)).toBe(
        true,
      );
    },
  );
  phrases.invalid.forEach(
    (entry: { narration: string; phrase: string; occurrence: number }) =>
      expect(hasPhrase(entry.narration, entry.phrase, entry.occurrence)).toBe(
        false,
      ),
  );
  expect(normalizePhrase("Straße, केंद्र! Ｒａｄｉｕｓ")).toBe(
    "strasse केंद्र radius",
  );
  expect(hasPhrase("क़ क़", "क़", 2)).toBe(true);
  expect(hasPhrase("center, center!", "CENTER", 2)).toBe(true);
  expect(hasPhrase("radius", "!!!", 1)).toBe(false);
  expect(hasPhrase("radius", "radius", 2)).toBe(false);
});

it("runs events once and computes stroke progress from audio time, freezing on pause and buffering", () => {
  const s = setup();
  s.play();
  const first = s.source.events[0];
  s.tick(first.startTimeSeconds + first.durationSeconds / 2);
  expect(s.board.getState().progress[first.objectId!]).toBeCloseTo(0.5);
  const revision = s.board.getState().document.revision;
  s.scheduler.pause(); // Freeze synchronously before the native pause event/UI update.
  expect(s.frames.callbacks.size).toBe(0);
  s.clock.emit("pause");
  for (let i = 0; i < 20; i++) s.frames.step();
  expect(s.board.getState().progress[first.objectId!]).toBeCloseTo(0.5);
  expect(s.frames.callbacks.size).toBe(0);
  s.play();
  s.play(); // duplicate playing events never create duplicate loops
  expect(s.frames.callbacks.size).toBe(1);
  s.clock.emit("stalled"); // network stall can still play buffered audio
  expect(s.frames.callbacks.size).toBe(1);
  s.clock.emit("waiting");
  s.frames.step();
  expect(s.board.getState().document.revision).toBe(revision);
  expect(s.frames.callbacks.size).toBe(0);
  s.play();
  s.tick(s.source.durationSeconds);
  expect(s.board.getState().document.appliedCommands).toHaveLength(
    s.source.events.length,
  );
  expect(new Set(s.scheduler.measurements.map((e) => e.actionId)).size).toBe(
    s.source.events.length,
  );
  s.scheduler.finish();
  expect(s.frames.callbacks.size).toBe(0);
  s.scheduler.dispose();
});

it("restores snapshots for forward/backward seeking and reconstructs intermediate strokes deterministically", () => {
  const s = setup();
  s.play();
  s.seek(s.source.durationSeconds);
  const final = s.board.getState().document;
  s.seek(0);
  const expected = createBoardStore();
  const reference = new BoardTimelineExecutor(emptyBoard(), s.source, expected);
  reference.seek(0);
  expect(s.board.getState().document).toEqual(expected.getState().document);
  const first = s.source.events[0];
  s.seek(first.startTimeSeconds + first.durationSeconds / 2);
  expect(s.board.getState().progress[first.objectId!]).toBeCloseTo(0.5);
  s.seek(s.source.durationSeconds);
  expect(s.board.getState().document).toEqual(final);
  // Reconstruction never masquerades as live dispatch measurements.
  expect(s.scheduler.measurements).toHaveLength(
    s.source.events.filter((e) => e.startTimeSeconds === 0).length,
  );
  s.scheduler.dispose();
  reference.dispose();
});

it("cancellation removes listeners/frames, ignores queued callbacks and permits repeated clean playback", () => {
  const s = setup();
  s.play();
  const stale = [...s.frames.callbacks.values()][0];
  s.scheduler.dispose();
  s.scheduler.dispose();
  const document = s.board.getState().document;
  s.clock.currentTime = s.source.durationSeconds;
  stale();
  s.clock.emit("playing");
  s.clock.emit("seeked");
  s.clock.emit("timeupdate");
  expect(s.frames.callbacks.size).toBe(0);
  expect(s.board.getState().document).toEqual(document);
  const executor = new BoardTimelineExecutor(emptyBoard(), s.source, s.board);
  const second = new MediaTimelineScheduler(
    s.clock as unknown as HTMLAudioElement,
    s.source,
    executor,
    s.frames,
  );
  s.clock.currentTime = 0;
  s.clock.emit("playing");
  s.clock.currentTime = s.source.durationSeconds;
  s.frames.step();
  second.finish();
  expect(s.board.getState().document.appliedCommands).toHaveLength(
    s.source.events.length,
  );
  second.dispose();
});

it("measures twenty events including simultaneous events within one mocked 60Hz audio sample", () => {
  const events = timingFixturePlan.operations.map(
    (command, operationIndex) => ({
      actionId: command.commandId,
      objectId:
        "id" in command
          ? command.id!
          : "objectId" in command
            ? command.objectId
            : null,
      command,
      operationIndex,
      startTimeSeconds: operationIndex < 3 ? 0.25 + operationIndex : 3.25,
      durationSeconds: operationIndex < 3 ? 0.2 : 0,
    }),
  );
  const s = setup(
    timelineSchema.parse({
      protocolVersion: "timeline.v1",
      durationSeconds: 4,
      events,
    }),
  );
  s.play();
  for (let frame = 1; frame <= 240; frame++) s.tick(frame / 60);
  s.scheduler.finish();
  expect(s.scheduler.measurements).toHaveLength(20);
  expect(
    Math.max(...s.scheduler.measurements.map((m) => m.errorMs)),
  ).toBeLessThanOrEqual(1000 / 60);
  expect(
    s.board.getState().document.appliedCommands.map((c) => c.commandId),
  ).toEqual(events.map((e) => e.actionId));
  s.scheduler.dispose();
});

it("rejects missing alignment/timeline and incomplete media completion before final drawing", () => {
  expect(timelineSchema.safeParse(null).success).toBe(false);
  const s = setup();
  expect(() => s.scheduler.finish()).toThrow("Audio ended before");
  s.scheduler.dispose();
  const plan = segmentPlanSchema.parse(fixture.segment);
  expect(plan.narration).toBeTruthy();
});
