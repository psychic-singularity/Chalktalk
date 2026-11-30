import { z } from "zod";

export const alignmentSchema = z
  .strictObject({
    characters: z.array(z.string().min(1).max(16)).min(1).max(2400),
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
});
export type Speech = z.infer<typeof speechSchema>;
export const synthesisRequestSchema = z.strictObject({
  narration: z.string().min(1).max(600).regex(/\S/u),
  language: z.enum(["en", "hi", "hinglish"]).optional(),
  cacheable: z.boolean().optional(),
});
export type SpeechItem = {
  id: string;
  narration: string;
  language: "en" | "hi" | "hinglish";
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

/** Serial segment player. No drawing timers or alignment-to-board scheduling. */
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

  constructor(
    private readonly update: (state: PlaybackState, error?: string) => void,
    private readonly load = synthesize,
    private readonly createAudio = () => new Audio(),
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
    void this.pump();
    return true;
  }

  private release() {
    if (this.audio) {
      this.audio.onended =
        this.audio.onerror =
        this.audio.onloadedmetadata =
          null;
      this.audio.pause();
      this.audio.removeAttribute("src");
      this.audio.load();
    }
    if (this.url) URL.revokeObjectURL(this.url);
    this.url = undefined;
    this.audio = undefined;
    this.speech = undefined;
  }

  stop(notify = true) {
    this.epoch++;
    this.attempt++;
    this.request?.abort();
    this.request = undefined;
    this.queue = [];
    this.current = undefined;
    this.paused = this.finishing = false;
    this.release();
    if (notify) this.set("idle");
  }

  pause() {
    this.paused = true;
    this.attempt++;
    this.audio?.pause();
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
      if (epoch === this.epoch && attempt === this.attempt && !this.paused)
        this.set("playing");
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

  private async pump() {
    if (this.current || this.paused || !this.queue.length) return;
    const item = this.queue.shift()!;
    this.current = item;
    const epoch = this.epoch;
    this.request = new AbortController();
    this.set("loading");
    try {
      const speech = await this.load(item, this.request.signal);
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
      audio.src = this.url;
      audio.onloadedmetadata = () => {
        if (
          !Number.isFinite(audio.duration) ||
          audio.duration <= 0 ||
          audio.duration > 60
        )
          this.fail(
            epoch,
            "Audio exceeds the short-segment limit or cannot be decoded. Use text teaching.",
          );
      };
      audio.onerror = () =>
        this.fail(
          epoch,
          "Audio could not be decoded. Retry or use text teaching.",
        );
      audio.onended = async () => {
        if (epoch !== this.epoch || this.finishing) return;
        this.finishing = true;
        this.set("waiting");
        try {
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
