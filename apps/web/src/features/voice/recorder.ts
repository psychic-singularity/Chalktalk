import { z } from "zod";
import type { PipelineMetrics } from "./metrics";

export const transcriptionSchema = z.strictObject({
  protocolVersion: z.literal("voice.v1"),
  transcript: z.string().min(1).max(2000).regex(/\S/u),
  languageCode: z.string().max(32).nullable(),
  provider: z.literal("sarvam"),
});

export type VoiceState =
  "idle" | "requesting" | "recording" | "processing" | "error";
export type VoiceLanguage = "en" | "hi" | "hinglish";
export const MAX_AUDIO_BYTES = 2 * 1024 * 1024;
export const MAX_RECORDING_MS = 25000;

export async function transcribeAudio(
  blob: Blob,
  language: VoiceLanguage,
  signal: AbortSignal,
) {
  if (!blob.size) throw new Error("No audio recorded. Speak and try again.");
  if (blob.size > MAX_AUDIO_BYTES)
    throw new Error("Recording exceeds 2 MiB. Record a shorter clip.");
  const response = await fetch(`/api/voice/transcribe?language=${language}`, {
    method: "POST",
    body: blob,
    headers: { "Content-Type": blob.type },
    cache: "no-store",
    credentials: "same-origin",
    signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const error = z
      .object({ error: z.object({ message: z.string().max(300) }) })
      .safeParse(payload);
    throw new Error(
      error.success
        ? error.data.error.message
        : `Transcription failed (${response.status}). Try again or type your question.`,
    );
  }
  const result = transcriptionSchema.safeParse(await response.json());
  if (!result.success)
    throw new Error("Invalid speech response. Retry or type your question.");
  return result.data;
}

/** One recording/upload at a time; epoch guards discard late permission and fetch results. */
export class VoiceRecorder {
  state: VoiceState = "idle";
  private epoch = 0;
  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private timer?: ReturnType<typeof setTimeout>;
  private request?: AbortController;

  constructor(
    private readonly update: (state: VoiceState, error?: string) => void,
    private readonly transcript: (text: string) => void,
    private readonly metrics?: PipelineMetrics,
  ) {}

  private set(state: VoiceState, error?: string) {
    this.state = state;
    this.update(state, error);
  }

  private release() {
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = undefined;
  }

  cancel(notify = true) {
    this.epoch++;
    this.request?.abort();
    if (this.recorder?.state !== "inactive") this.recorder?.stop();
    this.recorder = undefined;
    this.release();
    if (notify) this.set("idle");
  }

  stop() {
    if (this.state === "requesting") this.cancel();
    else if (this.state === "recording") {
      this.set("processing");
      this.recorder?.stop();
      this.release();
    }
  }

  async start(language: VoiceLanguage) {
    if (["requesting", "recording", "processing"].includes(this.state)) return;
    const epoch = ++this.epoch;
    this.set("requesting");
    try {
      if (
        !globalThis.isSecureContext ||
        !navigator.mediaDevices?.getUserMedia ||
        !globalThis.MediaRecorder
      )
        throw new Error(
          "Microphone recording requires HTTPS or localhost and a supported browser. Type your question instead.",
        );
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/mp4",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType)
        throw new Error(
          "No supported recording format. Type your question instead.",
        );
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (epoch !== this.epoch) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      this.stream = stream;
      const recorder = new MediaRecorder(stream, {
        mimeType,
        audioBitsPerSecond: 64000,
      });
      this.recorder = recorder;
      const chunks: Blob[] = [];
      let size = 0;
      recorder.ondataavailable = (event) => {
        if (epoch !== this.epoch) return;
        size += event.data.size;
        if (size > MAX_AUDIO_BYTES) {
          this.cancel(false);
          this.set("error", "Recording exceeds 2 MiB. Record a shorter clip.");
        } else if (event.data.size) chunks.push(event.data);
      };
      recorder.onerror = () => {
        if (epoch !== this.epoch) return;
        this.cancel(false);
        this.set(
          "error",
          "Microphone recording failed. Retry or type your question.",
        );
      };
      recorder.onstop = async () => {
        if (epoch !== this.epoch || this.recorder !== recorder) return;
        this.recorder = undefined;
        this.release();
        this.set("processing");
        this.request = new AbortController();
        const signal = this.request.signal;
        try {
          const recognize = () =>
            transcribeAudio(
              new Blob(chunks, { type: recorder.mimeType }),
              language,
              signal,
            );
          const result = this.metrics
            ? await this.metrics.measure("stt", recognize, this.request.signal)
            : await recognize();
          if (epoch !== this.epoch) return;
          this.transcript(result.transcript);
          this.set("idle");
        } catch (error) {
          if (epoch !== this.epoch) return;
          const message =
            error instanceof Error && error.name === "TimeoutError"
              ? "Speech recognition timed out. Retry or type your question."
              : error instanceof TypeError
                ? "Network error. Retry or type your question."
                : error instanceof Error
                  ? error.message
                  : "Transcription failed. Retry or type your question.";
          this.set("error", message);
        } finally {
          chunks.length = 0;
          if (epoch === this.epoch) this.request = undefined;
        }
      };
      recorder.start(250);
      this.set("recording");
      this.timer = setTimeout(() => this.stop(), MAX_RECORDING_MS);
    } catch (error) {
      if (epoch !== this.epoch) return;
      this.release();
      const message =
        error instanceof Error && error.name === "NotAllowedError"
          ? "Microphone permission denied. Allow microphone access in browser settings, or type your question."
          : error instanceof Error && error.name === "NotFoundError"
            ? "No microphone found. Connect a microphone or type your question."
            : error instanceof Error
              ? error.message
              : "Microphone unavailable. Type your question.";
      this.set("error", message);
    }
  }
}
