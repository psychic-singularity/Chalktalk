import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  MAX_AUDIO_BYTES,
  MAX_RECORDING_MS,
  VoiceRecorder,
  transcriptionSchema,
  transcribeAudio,
} from "./recorder";

const fixture = JSON.parse(
  readFileSync(resolve(process.cwd(), "../../fixtures/voice.json"), "utf8"),
);
const recognized = fixture.valid[0];
const track = { stop: vi.fn() };
const stream = { getTracks: () => [track] } as unknown as MediaStream;

class FakeRecorder {
  static isTypeSupported = (mime: string) => mime.startsWith("audio/webm");
  static current: FakeRecorder;
  state = "inactive";
  mimeType = "audio/webm;codecs=opus";
  ondataavailable?: (event: { data: Blob }) => void;
  onstop?: () => void;
  onerror?: () => void;
  constructor() {
    FakeRecorder.current = this;
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["mock audio"]) });
    this.onstop?.();
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("isSecureContext", true);
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  vi.stubGlobal("navigator", {
    mediaDevices: { getUserMedia: vi.fn().mockResolvedValue(stream) },
  });
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(JSON.stringify(recognized))),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("matches shared Pydantic valid/invalid fixtures", () => {
  fixture.valid.forEach((item: unknown) =>
    expect(transcriptionSchema.safeParse(item).success).toBe(true),
  );
  fixture.invalid.forEach((item: unknown) =>
    expect(transcriptionSchema.safeParse(item).success).toBe(false),
  );
});

it("uploads only browser audio to same-origin endpoint with selected language", async () => {
  const audio = new Blob(["audio"], { type: "audio/webm" });
  await transcribeAudio(audio, "hi", new AbortController().signal);
  expect(fetch).toHaveBeenCalledWith(
    "/api/voice/transcribe?language=hi",
    expect.objectContaining({
      body: audio,
      method: "POST",
      headers: { "Content-Type": "audio/webm" },
      credentials: "same-origin",
    }),
  );
});

it("records, releases microphone, processes, then delivers editable transcript", async () => {
  const state = vi.fn();
  const text = vi.fn();
  const recorder = new VoiceRecorder(state, text);
  await recorder.start("hinglish");
  expect(recorder.state).toBe("recording");
  recorder.stop();
  await vi.waitFor(() =>
    expect(text).toHaveBeenCalledWith(recognized.transcript),
  );
  expect(track.stop).toHaveBeenCalled();
  expect(state).toHaveBeenCalledWith("processing", undefined);
  expect(recorder.state).toBe("idle");
});

it("repeated stop callbacks upload and publish one transcript per capture", async () => {
  vi.mocked(fetch).mockImplementation(async () => Response.json(recognized));
  const text = vi.fn();
  const recorder = new VoiceRecorder(vi.fn(), text);
  await recorder.start("en");
  const duplicateStop = FakeRecorder.current.onstop!;
  recorder.stop();
  duplicateStop();
  await vi.waitFor(() => expect(text).toHaveBeenCalledOnce());
  expect(fetch).toHaveBeenCalledOnce();
  duplicateStop();
  expect(fetch).toHaveBeenCalledOnce();
  await recorder.start("en");
  recorder.stop();
  await vi.waitFor(() => expect(text).toHaveBeenCalledTimes(2));
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("permission release race stops late stream without recording/upload", async () => {
  let grant!: (value: MediaStream) => void;
  vi.mocked(navigator.mediaDevices.getUserMedia).mockReturnValue(
    new Promise((resolve) => {
      grant = resolve;
    }),
  );
  const recorder = new VoiceRecorder(vi.fn(), vi.fn());
  const pending = recorder.start("en");
  recorder.stop();
  grant(stream);
  await pending;
  expect(track.stop).toHaveBeenCalledOnce();
  expect(fetch).not.toHaveBeenCalled();
  expect(recorder.state).toBe("idle");
});

it("cancellation discards stale transcription even when fetch ignores abort", async () => {
  let respond!: (response: Response) => void;
  vi.mocked(fetch).mockReturnValue(
    new Promise((resolve) => {
      respond = resolve;
    }),
  );
  const text = vi.fn();
  const recorder = new VoiceRecorder(vi.fn(), text);
  await recorder.start("en");
  recorder.stop();
  recorder.cancel();
  respond(new Response(JSON.stringify(recognized)));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(text).not.toHaveBeenCalled();
  expect(recorder.state).toBe("idle");
});

it("automatically stops at recording limit", async () => {
  vi.useFakeTimers();
  const recorder = new VoiceRecorder(vi.fn(), vi.fn());
  await recorder.start("en");
  await vi.advanceTimersByTimeAsync(MAX_RECORDING_MS);
  expect(track.stop).toHaveBeenCalled();
  expect(FakeRecorder.current.state).toBe("inactive");
  recorder.cancel();
});

it.each(["NotAllowedError", "NotFoundError"])(
  "handles %s and allows retry",
  async (name) => {
    vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValueOnce(
      new DOMException("device", name),
    );
    const state = vi.fn();
    const recorder = new VoiceRecorder(state, vi.fn());
    await recorder.start("en");
    expect(recorder.state).toBe("error");
    expect(state.mock.lastCall?.[1]).toContain(
      name === "NotAllowedError" ? "permission denied" : "No microphone",
    );
    await recorder.start("en");
    expect(recorder.state).toBe("recording");
    recorder.cancel();
  },
);

it("rejects empty and oversize blobs before upload", async () => {
  const signal = new AbortController().signal;
  await expect(transcribeAudio(new Blob(), "en", signal)).rejects.toThrow(
    "No audio",
  );
  await expect(
    transcribeAudio(
      new Blob([new Uint8Array(MAX_AUDIO_BYTES + 1)]),
      "en",
      signal,
    ),
  ).rejects.toThrow("2 MiB");
  expect(fetch).not.toHaveBeenCalled();
});

it("handles network errors and stops tracks on recorder failure", async () => {
  vi.mocked(fetch).mockRejectedValue(new TypeError("Failed to fetch"));
  const state = vi.fn();
  const recorder = new VoiceRecorder(state, vi.fn());
  await recorder.start("en");
  recorder.stop();
  await vi.waitFor(() => expect(recorder.state).toBe("error"));
  expect(state.mock.lastCall?.[1]).toContain("Network error");
  await recorder.start("en");
  FakeRecorder.current.onerror?.();
  expect(track.stop).toHaveBeenCalled();
  expect(recorder.state).toBe("error");
});

it("handles provider failure and invalid wire response", async () => {
  vi.mocked(fetch).mockResolvedValueOnce(
    new Response(
      JSON.stringify({ error: { message: "No speech recognized." } }),
      { status: 422 },
    ),
  );
  await expect(
    transcribeAudio(new Blob(["a"]), "en", new AbortController().signal),
  ).rejects.toThrow("No speech");
  vi.mocked(fetch).mockResolvedValueOnce(
    new Response(JSON.stringify({ transcript: "invalid" })),
  );
  await expect(
    transcribeAudio(new Blob(["a"]), "en", new AbortController().signal),
  ).rejects.toThrow("Invalid speech response");
});
