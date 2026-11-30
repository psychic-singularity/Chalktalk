import { z } from "zod";
import { canonical } from "../board/reducer";
import { boardDocumentSchema, type BoardDocument } from "../board/schema";
import { segmentPlanSchema } from "../session/schema";
import {
  timelineSchema,
  type DrawingTimeline,
  type TimelineSink,
} from "../sync/timeline";
import {
  MediaTimelineScheduler,
  type SyncMeasurement,
} from "../sync/scheduler";
import { PipelineMetrics } from "./metrics";
import {
  exceedsMediaEndpoint,
  MEDIA_ENDPOINT_TOLERANCE_SECONDS,
} from "../sync/timing";
import type { InterruptionCursor, PlaybackSnapshot } from "../session/machine";

export const alignmentSchema = z
  .strictObject({
    characters: z
      .array(
        z
          .string()
          .min(1)
          .refine((value) => Array.from(value).length <= 16),
      )
      .min(1)
      .max(2400),
    character_start_times_seconds: z
      .array(z.number().finite().min(0).max(60))
      .min(1)
      .max(2400),
    character_end_times_seconds: z
      .array(z.number().finite().min(0).max(60))
      .min(1)
      .max(2400),
  })
  .refine((value) => {
    const starts = value.character_start_times_seconds,
      ends = value.character_end_times_seconds;
    return (
      value.characters.length === starts.length &&
      starts.length === ends.length &&
      starts.every(
        (start, i) => start <= ends[i] && (i === 0 || start >= starts[i - 1]),
      ) &&
      ends.every((end, i) => i === 0 || end >= ends[i - 1])
    );
  }, "Invalid character alignment");

export const speechSchema = z.strictObject({
  protocolVersion: z.literal("synthesis.v1"),
  mimeType: z.literal("audio/mpeg"),
  provider: z.literal("elevenlabs"),
  audio_base64: z
    .string()
    .min(4)
    .max(2000000)
    .regex(/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/),
  alignment: alignmentSchema,
  normalized_alignment: alignmentSchema.nullable(),
  timeline: timelineSchema.nullable().optional(),
  playbackId: z
    .string()
    .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/)
    .nullable()
    .optional(),
});
export type Speech = z.infer<typeof speechSchema>;
export const synthesisRequestSchema = z
  .strictObject({
    narration: z
      .string()
      .min(1)
      .refine((value) => Array.from(value).length <= 600)
      .regex(/\S/u),
    language: z.enum(["en", "hi", "hinglish"]).optional(),
    cacheable: z.boolean().optional(),
    segment: segmentPlanSchema.nullable().optional(),
    board: boardDocumentSchema.nullable().optional(),
    playbackScope: z
      .strictObject({
        sessionId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),
        turnId: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/),
        epoch: z.number().int().nonnegative(),
        segmentIndex: z.number().int().min(0).max(7),
      })
      .nullable()
      .optional(),
  })
  .refine(
    (value) =>
      Boolean(value.segment) === Boolean(value.board) &&
      (!value.playbackScope || Boolean(value.segment)) &&
      (!value.segment || value.segment.narration === value.narration),
    "Segment and snapshot must be supplied together with matching narration",
  );
export type SpeechItem = {
  id: string;
  narration: string;
  language: "en" | "hi" | "hinglish";
  segment?: z.infer<typeof segmentPlanSchema>;
  board?: BoardDocument;
  onTimeline?: (timeline: DrawingTimeline) => TimelineSink;
  onStarted?: () => void;
  playbackScope?: {
    sessionId: string;
    turnId: string;
    epoch: number;
    segmentIndex: number;
  };
  onEnded?: () => Promise<void>;
};
export type PlaybackState =
  "idle" | "loading" | "playing" | "paused" | "blocked" | "waiting" | "error";

export async function synthesize(
  item: SpeechItem,
  signal: AbortSignal,
): Promise<Speech> {
  const body = synthesisRequestSchema.parse({
    narration: item.narration,
    language: item.language,
    ...(item.segment ? { segment: item.segment, board: item.board } : {}),
    ...(item.playbackScope ? { playbackScope: item.playbackScope } : {}),
  });
  const response = await fetch("/api/voice/synthesize", {
    method: "POST",
    cache: "no-store",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
  });
  if (!response.ok) {
    const error = z
      .object({ error: z.object({ message: z.string().max(300) }) })
      .safeParse(await response.json().catch(() => null));
    throw new Error(
      error.success
        ? error.data.error.message
        : "Tutor audio failed. Retry or use text teaching.",
    );
  }
  const result = speechSchema.safeParse(
    await response.json().catch(() => null),
  );
  if (!result.success)
    throw new Error("Invalid tutor audio/alignment. Use text teaching.");
  return result.data;
}

/** Serial media player; one owned scheduler samples each segment's actual audio clock. */
export class SpeechPlayer {
  state: PlaybackState = "idle";
  speech?: Speech;
  private queue: SpeechItem[] = [];
  private current?: SpeechItem;
  private audio?: HTMLAudioElement;
  private url?: string;
  private request?: AbortController;
  private epoch = 0;
  private attempt = 0;
  private paused = false;
  private finishing = false;
  private scheduler?: MediaTimelineScheduler;
  private samples: SyncMeasurement[] = [];
  private prefetch?: {
    id: string;
    request: AbortController;
    result: Promise<{ speech: Speech } | { error: unknown }>;
  };
  private started = false;
  get measurements(): SyncMeasurement[] {
    return [...this.samples, ...(this.scheduler?.measurements ?? [])];
  }
  get currentTime() {
    return this.audio?.currentTime ?? 0;
  }
  get duration() {
    return this.audio?.duration ?? 0;
  }
  snapshot(): PlaybackSnapshot {
    const time = this.audio?.currentTime ?? 0;
    const events = this.speech?.timeline?.events ?? [];
    const actions = events.length
      ? events.map((event) => event.actionId)
      : (this.current?.segment?.operations.map(
          (command) => command.commandId,
        ) ?? []);
    const count = this.started
      ? events.filter((event) => event.startTimeSeconds <= time).length
      : 0;
    return {
      cursor:
        this.started && this.speech?.playbackId && this.current?.playbackScope
          ? {
              segmentIndex: this.current.playbackScope.segmentIndex,
              playbackId: this.speech.playbackId,
              audioPositionSeconds: time,
              appliedOperationCount: count,
            }
          : null,
      completedActionIds: events.slice(0, count).map((event) => event.actionId),
      pendingActionIds: [
        ...actions.slice(count),
        ...this.queue.flatMap(
          (item) =>
            item.segment?.operations.map((command) => command.commandId) ?? [],
        ),
      ],
    };
  }
  interrupt(): InterruptionCursor | null {
    this.audio?.pause();
    const cursor = this.snapshot().cursor;
    if (this.started) this.scheduler?.interrupt();
    this.stop();
    return cursor;
  }
  seek(seconds: number) {
    if (
      !this.audio ||
      this.finishing ||
      !Number.isFinite(this.audio.duration) ||
      this.audio.duration <= 0 ||
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      seconds > this.audio.duration
    )
      return false;
    try {
      this.audio.currentTime = seconds;
      return true;
    } catch {
      return false;
    }
  }

  constructor(
    private readonly update: (state: PlaybackState, error?: string) => void,
    private readonly load = synthesize,
    private readonly createAudio = () => new Audio(),
    private readonly metrics?: PipelineMetrics,
  ) {}

  private set(state: PlaybackState, error?: string) {
    this.state = state;
    this.update(state, error);
  }

  enqueue(item: SpeechItem): boolean {
    if (
      this.current?.id === item.id ||
      this.queue.some((entry) => entry.id === item.id)
    )
      return true;
    if (this.queue.length >= 1) return false; // Current segment plus at most one pending segment.
    this.queue.push(item);
    if (this.state === "playing") this.beginPrefetch();
    void this.pump();
    return true;
  }

  private release() {
    if (this.scheduler) {
      this.samples.push(...this.scheduler.measurements);
      this.scheduler.measurements.forEach((sample) =>
        this.metrics?.record("sync_error", Math.abs(sample.errorMs)),
      );
    }
    this.scheduler?.dispose();
    this.scheduler = undefined;
    if (this.audio) {
      this.audio.onended =
        this.audio.onerror =
        this.audio.onloadedmetadata =
        this.audio.onplaying =
        this.audio.onwaiting =
          null;
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = undefined;
    this.audio = undefined;
    this.speech = undefined;
    this.started = false;
  }

  stop(notify = true) {
    this.epoch++;
    this.attempt++;
    this.request?.abort();
    this.prefetch?.request.abort();
    this.prefetch = undefined;
    this.metrics?.stop();
    this.request = undefined;
    this.queue = [];
    this.current = undefined;
    this.paused = this.finishing = false;
    this.release();
    if (notify) this.set("idle");
  }

  clearMeasurements() {
    this.samples = [];
  }

  pause() {
    this.paused = true;
    this.attempt++;
    this.audio?.pause();
    this.scheduler?.pause();
    this.set("paused");
  }

  resume() {
    this.paused = false;
    if (this.audio && !this.finishing) void this.play(this.epoch);
    else if (!this.current) void this.pump();
    else this.set(this.finishing ? "waiting" : "loading");
  }

  private fail(epoch: number, message: string) {
    if (epoch !== this.epoch) return;
    this.stop(false);
    this.set("error", message);
  }

  private async play(epoch: number) {
    const attempt = ++this.attempt;
    try {
      await this.audio!.play();
      if (epoch === this.epoch && attempt === this.attempt && !this.paused) {
        this.set("playing");
        this.beginPrefetch();
      }
    } catch (error) {
      if (epoch !== this.epoch || attempt !== this.attempt) return;
      if (error instanceof Error && error.name === "NotAllowedError")
        this.set(
          "blocked",
          "Browser blocked playback. Press Resume audio to allow it.",
        );
      else
        this.fail(epoch, "Audio playback failed. Retry or use text teaching.");
    }
  }

  private loadSpeech(item: SpeechItem, signal: AbortSignal) {
    return this.metrics
      ? this.metrics.measure("tts", () => this.load(item, signal), signal)
      : this.load(item, signal);
  }

  private beginPrefetch() {
    const next = this.queue[0];
    if (!next || this.prefetch || this.paused || !this.current) return;
    const request = new AbortController();
    // Resolve errors as data: a failed future clip must not interrupt the current one.
    const result = this.loadSpeech(next, request.signal).then(
      (speech) => ({ speech }),
      (error) => ({ error }),
    );
    this.prefetch = { id: next.id, request, result };
  }

  private async pump() {
    if (this.current || this.paused || !this.queue.length) return;
    const item = this.queue.shift()!;
    this.current = item;
    const epoch = this.epoch;
    const prefetched =
      this.prefetch?.id === item.id ? this.prefetch : undefined;
    this.prefetch = undefined;
    this.request = prefetched?.request ?? new AbortController();
    this.set("loading");
    try {
      const result = prefetched
        ? await prefetched.result
        : { speech: await this.loadSpeech(item, this.request.signal) };
      if ("error" in result) throw result.error;
      const speech = result.speech;
      if (epoch !== this.epoch) return;
      const bytes = Uint8Array.from(atob(speech.audio_base64), (char) =>
        char.charCodeAt(0),
      );
      if (
        !(bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51) &&
        !(bytes[0] === 255 && (bytes[1] & 224) === 224)
      )
        throw new Error("Invalid MP3");
      this.speech = speech;
      this.url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
      const audio = (this.audio = this.createAudio());
      if (item.onTimeline) {
        if (!speech.timeline)
          throw new Error(
            "Missing synchronized drawing timeline. Use text teaching.",
          );
        if (
          !item.segment ||
          speech.timeline.events.length !== item.segment.operations.length ||
          speech.timeline.events.some(
            (event, index) =>
              canonical(event.command) !==
              canonical(item.segment!.operations[index]),
          )
        )
          throw new Error(
            "Drawing timeline does not match the teaching segment.",
          );
        this.scheduler = new MediaTimelineScheduler(
          audio,
          speech.timeline,
          item.onTimeline(speech.timeline),
          undefined,
          () =>
            this.fail(
              epoch,
              "Drawing playback failed. Stop and use text teaching.",
            ),
        );
      }
      audio.onplaying = () => {
        if (this.audio === audio && epoch === this.epoch && !this.paused) {
          if (!this.started) {
            this.started = true;
            this.metrics?.audioStarted(item.id);
            item.onStarted?.();
          }
          this.set("playing");
          this.beginPrefetch();
        }
      };
      audio.onwaiting = () => {
        if (this.audio === audio && epoch === this.epoch && !this.paused)
          this.set("waiting");
      };
      audio.src = this.url;
      audio.onloadedmetadata = () => {
        if (this.audio !== audio || epoch !== this.epoch) return;
        const duration = audio.duration;
        if (!Number.isFinite(duration) || duration <= 0) {
          this.fail(
            epoch,
            `Audio duration is invalid or unavailable (${String(duration)} seconds). Retry or use text teaching.`,
          );
          return;
        }
        if (duration > 60) {
          this.fail(
            epoch,
            `Audio is too long: ${duration.toFixed(6)} seconds; limit 60 seconds. Use text teaching.`,
          );
          return;
        }
        const alignmentEnd = Math.max(
          ...speech.alignment.character_end_times_seconds,
        );
        const timelineEnd = speech.timeline?.durationSeconds;
        if (
          exceedsMediaEndpoint(alignmentEnd, duration) ||
          (timelineEnd != null && exceedsMediaEndpoint(timelineEnd, duration))
        ) {
          const excessMs =
            (Math.max(alignmentEnd, timelineEnd ?? 0) - duration) * 1000;
          this.fail(
            epoch,
            `Audio timing mismatch: decoded ${duration.toFixed(6)} s; narration end ${alignmentEnd.toFixed(6)} s; drawing end ${timelineEnd == null ? "none" : `${timelineEnd.toFixed(6)} s`}; excess ${excessMs.toFixed(6)} ms (allowed ${MEDIA_ENDPOINT_TOLERANCE_SECONDS * 1000} ms). Use text teaching.`,
          );
        }
      };
      audio.onerror = () => {
        if (this.audio !== audio || epoch !== this.epoch) return;
        this.fail(
          epoch,
          "Audio could not be decoded. Retry or use text teaching.",
        );
      };
      audio.onended = async () => {
        if (
          epoch !== this.epoch ||
          this.finishing ||
          this.audio !== audio ||
          this.current !== item
        )
          return;
        this.finishing = true;
        this.metrics?.audioEnded();
        this.set("waiting");
        try {
          this.scheduler?.finish();
          await item.onEnded?.();
          if (epoch !== this.epoch) return;
          this.release();
          this.current = undefined;
          this.finishing = false;
          this.set(this.paused ? "paused" : "idle");
          void this.pump();
        } catch {
          this.fail(
            epoch,
            "Could not deliver this teaching step. Use the text retry control.",
          );
        }
      };
      if (this.paused) this.set("paused");
      else await this.play(epoch);
    } catch (error) {
      this.fail(
        epoch,
        error instanceof Error && error.name === "TimeoutError"
          ? "Tutor audio timed out. Retry or use text teaching."
          : error instanceof TypeError
            ? "Audio network error. Retry or use text teaching."
            : error instanceof Error
              ? error.message
              : "Tutor audio failed. Use text teaching.",
      );
    }
  }
}
