import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import {
  SpeechPlayer,
  speechSchema,
  synthesisRequestSchema,
  synthesize,
  type Speech,
} from "./speech";
import { LessonAudio } from "./lesson-audio";
import { createSessionStore } from "../session/store";
import { sessionSchema, turnSchema } from "../session/schema";

const fixtures = JSON.parse(
  readFileSync(resolve(process.cwd(), "../../fixtures/synthesis.json"), "utf8"),
);
const speech: Speech = fixtures.valid[0];
const teaching = JSON.parse(
  readFileSync(resolve(process.cwd(), "../../fixtures/teaching.json"), "utf8"),
);
class FakeAudio extends EventTarget {
  src = "";
  duration = 0.2;
  currentTime = 0.2;
  onended: ((event: Event) => unknown) | null = null;
  onerror: ((event: Event) => unknown) | null = null;
  onloadedmetadata: ((event: Event) => unknown) | null = null;
  onplaying: ((event: Event) => unknown) | null = null;
  play = vi.fn().mockResolvedValue(undefined);
  pause = vi.fn();
  removeAttribute = vi.fn();
  load = vi.fn();
}
const item = (id = "one") => ({ id, narration: "Hi", language: "en" as const });
const cleanups: (() => void)[] = [];
function setup(load = vi.fn<typeof synthesize>().mockResolvedValue(speech)) {
  const audios: FakeAudio[] = [];
  const create = () => {
    const audio = new FakeAudio();
    audios.push(audio);
    return audio as unknown as HTMLAudioElement;
  };
  const update = vi.fn();
  const player = new SpeechPlayer(update, load, create);
  cleanups.push(() => player.stop());
  return { player, load, audios, update, create };
}
beforeEach(() => {
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
});
afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("agrees with shared Pydantic speech/request fixtures and preserves both texts", () => {
  fixtures.valid.forEach((v: unknown) =>
    expect(speechSchema.safeParse(v).success).toBe(true),
  );
  fixtures.invalid.forEach((v: unknown) =>
    expect(speechSchema.safeParse(v).success).toBe(false),
  );
  fixtures.request.valid.forEach((v: unknown) =>
    expect(synthesisRequestSchema.safeParse(v).success).toBe(true),
  );
  fixtures.request.invalid.forEach((v: unknown) =>
    expect(synthesisRequestSchema.safeParse(v).success).toBe(false),
  );
  const parsed = speechSchema.parse(speech);
  expect(parsed.alignment.characters.join("")).toBe("Hi");
  expect(parsed.normalized_alignment!.characters.join("")).toBe("HI");
});

it("uses same-origin synthesis without keys or cache opt-in", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(speech)));
  await synthesize(item(), new AbortController().signal);
  expect(fetch).toHaveBeenCalledWith(
    "/api/voice/synthesize",
    expect.objectContaining({
      body: JSON.stringify({ narration: "Hi", language: "en" }),
      headers: { "Content-Type": "application/json" },
      cache: "no-store",
    }),
  );
  await expect(
    synthesize(
      { ...item(), narration: "x".repeat(601) },
      new AbortController().signal,
    ),
  ).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it("counts synthesis and alignment limits in Unicode code points", () => {
  expect(
    synthesisRequestSchema.safeParse({ narration: "😀".repeat(600) }).success,
  ).toBe(true);
  expect(
    synthesisRequestSchema.safeParse({ narration: "😀".repeat(601) }).success,
  ).toBe(false);
  expect(
    speechSchema.safeParse({
      ...speech,
      alignment: {
        characters: ["😀".repeat(16)],
        character_start_times_seconds: [0],
        character_end_times_seconds: [0.2],
      },
    }).success,
  ).toBe(true);
});

it("rejects missing synchronized timeline before playback or drawing begins", async () => {
  const { player, audios } = setup();
  const onTimeline = vi.fn();
  player.enqueue({ ...item(), onTimeline });
  await vi.waitFor(() => expect(player.state).toBe("error"));
  expect(audios[0].play).not.toHaveBeenCalled();
  expect(onTimeline).not.toHaveBeenCalled();
});

it("ignores callbacks retained from an already completed previous clip", async () => {
  const { player, audios } = setup();
  const ended = vi.fn().mockResolvedValue(undefined);
  player.enqueue({ ...item(), onEnded: ended });
  player.enqueue(item("next"));
  await vi.waitFor(() => expect(player.state).toBe("playing"));
  const oldEnded = audios[0].onended,
    oldError = audios[0].onerror;
  await oldEnded?.(new Event("ended"));
  await vi.waitFor(() => expect(audios).toHaveLength(2));
  await oldEnded?.(new Event("ended"));
  oldError?.(new Event("error"));
  expect(ended).toHaveBeenCalledOnce();
  expect(player.state).toBe("playing");
});

it("returns actionable rate-limit and invalid alignment errors", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json(
          { error: { message: "Wait and retry." } },
          { status: 429 },
        ),
      )
      .mockResolvedValueOnce(Response.json(fixtures.invalid[0])),
  );
  await expect(
    synthesize(item(), new AbortController().signal),
  ).rejects.toThrow("Wait and retry");
  await expect(
    synthesize(item(), new AbortController().signal),
  ).rejects.toThrow("Invalid tutor audio");
});

it("plays serially, pauses/resumes without resynthesis and acknowledges only on ended", async () => {
  const { player, load, audios } = setup();
  const ended = vi.fn().mockResolvedValue(undefined);
  player.enqueue({ ...item(), onEnded: ended });
  player.enqueue(item("two"));
  expect(player.enqueue(item("three"))).toBe(false);
  await vi.waitFor(() => expect(player.state).toBe("playing"));
  expect(load).toHaveBeenCalledTimes(2);
  expect(audios).toHaveLength(1); // Future synthesis is ready; audio/drawings remain ordered.
  expect(ended).not.toHaveBeenCalled();
  player.pause();
  expect(player.state).toBe("paused");
  player.resume();
  await vi.waitFor(() => expect(player.state).toBe("playing"));
  expect(audios[0].play).toHaveBeenCalledTimes(2);
  await audios[0].onended?.(new Event("ended"));
  await vi.waitFor(() => expect(audios).toHaveLength(2));
  expect(ended).toHaveBeenCalledOnce();
  expect(load).toHaveBeenCalledTimes(2);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:test");
});

it("keeps blocked audio available for a direct user-gesture resume", async () => {
  const { player, audios } = setup();
  player.enqueue(item());
  // pump yields at synthesis before creating/playing audio.
  await vi.waitFor(() => expect(audios).toHaveLength(1));
  player.pause();
  audios[0].play.mockRejectedValueOnce(
    new DOMException("blocked", "NotAllowedError"),
  );
  player.resume();
  await vi.waitFor(() => expect(player.state).toBe("blocked"));
  player.resume();
  await vi.waitFor(() => expect(player.state).toBe("playing"));
});

it("pause during synthesis prevents automatic playback until resumed", async () => {
  let resolve!: (speech: Speech) => void;
  const load = vi.fn<typeof synthesize>().mockReturnValue(
    new Promise((r) => {
      resolve = r;
    }),
  );
  const { player, audios } = setup(load);
  player.enqueue(item());
  player.pause();
  resolve(speech);
  await vi.waitFor(() => expect(audios).toHaveLength(1));
  expect(audios[0].play).not.toHaveBeenCalled();
  player.resume();
  await vi.waitFor(() => expect(player.state).toBe("playing"));
});

it("stop aborts synthesis and discards a late response even if fetch ignores abort", async () => {
  let resolve!: (speech: Speech) => void;
  const load = vi.fn<typeof synthesize>().mockReturnValue(
    new Promise((r) => {
      resolve = r;
    }),
  );
  const { player, audios } = setup(load);
  player.enqueue(item());
  player.stop();
  expect(load.mock.calls[0][1].aborted).toBe(true);
  resolve(speech);
  await new Promise((r) => setTimeout(r, 10));
  expect(audios).toHaveLength(0);
  expect(player.state).toBe("idle");
});

it("stopped or disposed playback never acknowledges a late ended event", async () => {
  const { player, audios } = setup();
  const ended = vi.fn();
  player.enqueue({ ...item(), onEnded: ended });
  await vi.waitFor(() => expect(player.state).toBe("playing"));
  const late = audios[0].onended;
  player.stop();
  await late?.(new Event("ended"));
  expect(ended).not.toHaveBeenCalled();
  expect(audios[0].pause).toHaveBeenCalled();
});

it.each(["decode", "duration", "delivery"])(
  "handles %s failures without starting queued work",
  async (failure) => {
    const { player, audios, load } = setup();
    player.enqueue({
      ...item(),
      onEnded: async () => {
        throw new Error("failed");
      },
    });
    player.enqueue(item("two"));
    await vi.waitFor(() => expect(player.state).toBe("playing"));
    if (failure === "decode") audios[0].onerror?.(new Event("error"));
    if (failure === "duration") {
      audios[0].duration = 61;
      audios[0].onloadedmetadata?.(new Event("loadedmetadata"));
    }
    if (failure === "delivery") await audios[0].onended?.(new Event("ended"));
    expect(player.state).toBe("error");
    expect(load).toHaveBeenCalledTimes(2); // One bounded prefetched clip is discarded on failure.
  },
);

it("lesson playback follows incremental server delivery and cancels on session replacement", async () => {
  const store = createSessionStore();
  const session = sessionSchema.parse(teaching.session.valid[0]);
  const turn = turnSchema.parse(teaching.turn.valid[0]);
  const first = {
    ...turn.segments[0],
    index: 0,
    segmentId: "segment-one",
    narration: "Hi",
    operations: [],
    cues: [],
  };
  store.setState({
    session: {
      ...session,
      activeTurnId: turn.turnId,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    },
    turn: { ...turn, segments: [first], acknowledgedIndex: -1 },
  });
  const { load, create, audios } = setup();
  load.mockResolvedValue({
    ...speech,
    timeline: {
      protocolVersion: "timeline.v1",
      durationSeconds: 0.2,
      events: [],
    },
  });
  const update = vi.fn();
  const lesson = new LessonAudio(
    store,
    update,
    (notify) => new SpeechPlayer(notify, load, create),
  );
  const dispose = lesson.connect();
  cleanups.push(dispose);
  const deliver = vi.fn(async () => {
    const current = store.getState().turn!;
    store.setState({
      turn: {
        ...current,
        acknowledgedIndex: 0,
        segments: [
          first,
          { ...first, index: 1, segmentId: "segment-two", narration: "Next" },
        ],
      },
    });
  });
  store.setState({ deliver });
  lesson.start();
  await vi.waitFor(() => expect(lesson.player.state).toBe("playing"));
  expect(deliver).not.toHaveBeenCalled();
  await audios[0].onended?.(new Event("ended"));
  await vi.waitFor(() => expect(audios).toHaveLength(2));
  expect(deliver).toHaveBeenCalledTimes(1);
  expect(load.mock.calls.map(([item]) => item.narration)).toEqual([
    "Hi",
    "Next",
  ]);
  const late = audios[1].onended;
  store.setState({ session: null, turn: null, busy: true });
  await late?.(new Event("ended"));
  expect(deliver).toHaveBeenCalledTimes(1);
  expect(lesson.player.state).toBe("idle");
});

it("session expiry cancels even a paused lesson", async () => {
  vi.useFakeTimers();
  const store = createSessionStore();
  const session = sessionSchema.parse(teaching.session.valid[0]);
  const turn = turnSchema.parse(teaching.turn.valid[0]);
  store.setState({
    session: {
      ...session,
      activeTurnId: turn.turnId,
      expiresAt: new Date(Date.now() + 1000).toISOString(),
    },
    turn,
  });
  const { load, create } = setup();
  const lesson = new LessonAudio(
    store,
    vi.fn(),
    (notify) => new SpeechPlayer(notify, load, create),
  );
  cleanups.push(lesson.connect());
  lesson.start();
  await vi.advanceTimersByTimeAsync(0);
  lesson.player.pause();
  await vi.advanceTimersByTimeAsync(1001);
  expect(lesson.player.state).toBe("idle");
});

it("prefetches one clip during playback but waits for ordered acknowledgement before playing it", async () => {
  const { player, audios, load } = setup();
  let acknowledge!: () => void;
  const delivery = new Promise<void>((resolve) => {
    acknowledge = resolve;
  });
  player.enqueue({ ...item(), onEnded: () => delivery });
  player.enqueue(item("two"));
  expect(player.enqueue(item("three"))).toBe(false);
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(audios).toHaveLength(1);
  const completion = audios[0].onended?.(new Event("ended"));
  await Promise.resolve();
  expect(audios).toHaveLength(1);
  acknowledge();
  await completion;
  await vi.waitFor(() => expect(audios).toHaveLength(2));
  expect(load).toHaveBeenCalledTimes(2);
});

it("keeps current playback useful when future synthesis fails", async () => {
  const load = vi
    .fn<typeof synthesize>()
    .mockResolvedValueOnce(speech)
    .mockRejectedValueOnce(Error("Next voice unavailable"));
  const { player, audios } = setup(load);
  const delivered = vi.fn().mockResolvedValue(undefined);
  player.enqueue({ ...item(), onEnded: delivered });
  player.enqueue(item("next"));
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(player.state).toBe("playing");
  expect(delivered).not.toHaveBeenCalled();
  await audios[0].onended?.(new Event("ended"));
  await vi.waitFor(() => expect(player.state).toBe("error"));
  expect(delivered).toHaveBeenCalledOnce();
  expect(audios).toHaveLength(1);
});

it("aborts queued synthesis and discards late prefetch results on stop", async () => {
  let resolve!: (speech: Speech) => void;
  const load = vi
    .fn<typeof synthesize>()
    .mockResolvedValueOnce(speech)
    .mockImplementationOnce(
      () =>
        new Promise((r) => {
          resolve = r;
        }),
    );
  const { player, audios } = setup(load);
  player.enqueue(item());
  player.enqueue(item("next"));
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  const signal = load.mock.calls[1][1];
  player.stop();
  expect(signal.aborted).toBe(true);
  resolve(speech);
  await Promise.resolve();
  await Promise.resolve();
  expect(audios).toHaveLength(1);
  expect(player.state).toBe("idle");
});

it("starts one generation request on actual playing and cancels it when the session changes", async () => {
  const store = createSessionStore();
  const session = sessionSchema.parse(teaching.session.valid[0]),
    turn = turnSchema.parse(teaching.turn.valid[0]);
  const segment = {
    ...turn.segments[0],
    index: 0,
    narration: "Hi",
    operations: [],
    cues: [],
    isFinal: false,
    continuation: "continue" as const,
  };
  const prefetch = vi
    .fn<(index: number, signal: AbortSignal) => Promise<void>>()
    .mockResolvedValue(undefined);
  store.setState({
    session: {
      ...session,
      activeTurnId: turn.turnId,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    },
    turn: { ...turn, acknowledgedIndex: -1, segments: [segment] },
    prefetch,
  });
  const { load, create, audios } = setup();
  load.mockResolvedValue({
    ...speech,
    timeline: {
      protocolVersion: "timeline.v1",
      durationSeconds: 0.2,
      events: [],
    },
  });
  const lesson = new LessonAudio(
    store,
    vi.fn(),
    (notify) => new SpeechPlayer(notify, load, create),
  );
  cleanups.push(lesson.connect());
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(turn)));
  lesson.start();
  lesson.start();
  await vi.waitFor(() => expect(audios).toHaveLength(1));
  expect(prefetch).not.toHaveBeenCalled();
  audios[0].onplaying?.(new Event("playing"));
  audios[0].onplaying?.(new Event("playing"));
  expect(prefetch).toHaveBeenCalledOnce();
  store.setState({ session: null, turn: null, busy: true });
  expect(prefetch.mock.calls[0][1].aborted).toBe(true);
  expect(fetch).toHaveBeenCalledWith(
    expect.stringContaining("/prefetch/cancel"),
    expect.objectContaining({ keepalive: true }),
  );
  expect(lesson.player.state).toBe("idle");
});
