import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import {
  sessionSchema,
  turnSchema,
  interruptSchema,
  resumeSchema,
} from "./schema";
import { speechSchema, synthesisRequestSchema } from "../voice/speech";
import { createSessionStore } from "./store";
import { transition } from "./machine";
import { emptyBoard } from "../board/reducer";
import { createBoardStore } from "../board/store";
import { BoardTimelineExecutor } from "../sync/executor";
import { timelineSchema } from "../sync/timeline";

const fixture = JSON.parse(
  readFileSync(resolve(process.cwd(), "../../fixtures/teaching.json"), "utf8"),
);
function setup(active = true) {
  const store = createSessionStore();
  const original = sessionSchema.parse(fixture.session.valid[0]);
  const turn = {
    ...turnSchema.parse(fixture.turn.valid[0]),
    epoch: 1,
    mode: original.mode,
  };
  const session = {
    ...original,
    board: emptyBoard(),
    boardRevision: 0,
    epoch: active ? 1 : 0,
    activeTurnId: active ? turn.turnId : null,
    expiresAt: new Date(Date.now() + 60000).toISOString(),
  };
  store.setState({
    session,
    turn: active ? turn : null,
    phase: active ? "TEACHING" : "IDLE",
  });
  const cursor = {
    segmentIndex: 0,
    playbackId: "played-current",
    audioPositionSeconds: 0.5,
    appliedOperationCount: 0,
  };
  const interrupt = vi.fn(() => cursor),
    stop = vi.fn();
  store.getState().registerPlayback({
    interrupt,
    stop,
    snapshot: () => ({
      cursor,
      completedActionIds: [],
      pendingActionIds: [],
    }),
  });
  const interrupted = {
    ...session,
    epoch: 2,
    activeTurnId: null,
    state: "INTERRUPTED" as const,
    currentTurnId: turn.turnId,
    resumeAvailable: true,
    interruption: {
      turnId: turn.turnId,
      segmentIndex: 0,
      audioPositionSeconds: 0.5,
      appliedOperationCount: 0,
    },
  };
  return { store, session, turn, interrupted, cursor, interrupt, stop };
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("matches the shared M5 state, interruption, resume and scoped speech contracts", () => {
  const cases = JSON.parse(
    readFileSync(
      resolve(process.cwd(), "../../fixtures/interruptions.json"),
      "utf8",
    ),
  );
  for (const [name, schema] of [
    ["interrupt", interruptSchema],
    ["resume", resumeSchema],
    ["session", sessionSchema],
    ["turn", turnSchema],
    ["synthesisRequest", synthesisRequestSchema],
    ["speech", speechSchema],
  ] as const) {
    cases[name].valid.forEach((value: unknown) =>
      expect(schema.safeParse(value).success, `${name} valid`).toBe(true),
    );
    cases[name].invalid.forEach((value: unknown) =>
      expect(schema.safeParse(value).success, `${name} invalid`).toBe(false),
    );
  }
});

it("defines capture, thinking, teaching, interruption, completion and error transitions", () => {
  expect(transition("IDLE", "listen")).toBe("LISTENING");
  expect(transition("LISTENING", "think")).toBe("THINKING");
  expect(transition("THINKING", "teach")).toBe("TEACHING");
  expect(transition("TEACHING", "interrupt")).toBe("INTERRUPTED");
  expect(() => transition("INTERRUPTED", "teach")).toThrow();
  expect(transition("INTERRUPTED", "fail")).toBe("ERROR");
  expect(transition("ERROR", "reset")).toBe("IDLE");
  expect(transition("TEACHING", "complete")).toBe("COMPLETED");
});

it("stops synchronously and coalesces rapid mic interruptions until canonical reconciliation", async () => {
  const s = setup();
  let resolve!: (response: Response) => void;
  const fetcher = vi.fn().mockImplementation(
    () =>
      new Promise<Response>((r) => {
        resolve = r;
      }),
  );
  vi.stubGlobal("fetch", fetcher);
  const first = s.store.getState().beginListening(),
    second = s.store.getState().beginListening();
  expect(s.interrupt).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledOnce();
  expect(s.store.getState().phase).toBe("LISTENING");
  expect(s.store.getState().turn).toBeNull();
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toMatchObject({
    turnId: s.turn.turnId,
    epoch: 1,
    cursor: s.cursor,
    listening: true,
  });
  resolve(Response.json(s.interrupted));
  expect(await first).toBe(true);
  expect(await second).toBe(true);
  expect(s.store.getState().session?.epoch).toBe(2);
  expect(s.store.getState().busy).toBe(false);
});

it("coalesces concurrent submissions during interruption without replacing the accepted request ID", async () => {
  const s = setup();
  let reconcile!: (response: Response) => void;
  const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
    (url, init) => {
      if (url.endsWith("/interrupt")) {
        if (fetcher.mock.calls.length === 1)
          return new Promise((complete) => {
            reconcile = complete;
          });
        return Promise.resolve(Response.json({ ...s.interrupted, epoch: 3 }));
      }
      if (url.endsWith("/lesson-turns"))
        return new Promise((_complete, reject) => {
          init.signal?.addEventListener(
            "abort",
            () => reject(new DOMException("Aborted", "AbortError")),
            { once: true },
          );
        });
      throw Error("Unexpected request");
    },
  );
  vi.stubGlobal("fetch", fetcher);
  const first = s.store
    .getState()
    .ask("Why is a BFS node not processed twice?", { intent: "question" });
  const duplicate = s.store
    .getState()
    .ask("Why is a BFS node not processed twice?", { intent: "question" });
  reconcile(Response.json(s.interrupted));
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  const accepted = JSON.parse(fetcher.mock.calls[1][1].body as string);
  await s.store.getState().beginListening();
  const interrupted = JSON.parse(fetcher.mock.calls[2][1].body as string);
  expect(interrupted.pendingRequestId).toBe(accepted.requestId);
  await Promise.all([first, duplicate]);
  expect(
    fetcher.mock.calls.filter(([url]) => url.endsWith("/lesson-turns")),
  ).toHaveLength(1);
});

it("tombstones an unknown in-flight question and ignores its late response even if fetch ignores abort", async () => {
  const s = setup(false);
  let oldResolve!: (response: Response) => void;
  const fetcher = vi.fn<
    (
      url: string,
      init: { body: string; signal: AbortSignal },
    ) => Promise<Response>
  >(async (url) => {
    if (url.endsWith("/lesson-turns"))
      return new Promise<Response>((r) => {
        oldResolve = r;
      });
    if (url.endsWith("/interrupt")) return Response.json(s.interrupted);
    throw Error("Unexpected request");
  });
  vi.stubGlobal("fetch", fetcher);
  const ask = s.store.getState().ask("Explain TCP congestion control");
  const questionRequest = JSON.parse(fetcher.mock.calls[0][1].body);
  const listening = s.store.getState().beginListening();
  expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
  const interruptBody = JSON.parse(fetcher.mock.calls[1][1].body);
  expect(interruptBody).toMatchObject({
    turnId: null,
    pendingRequestId: questionRequest.requestId,
    epoch: 0,
  });
  await listening;
  oldResolve(
    Response.json({
      session: { ...s.session, activeTurnId: s.turn.turnId, epoch: 1 },
      turn: s.turn,
    }),
  );
  await ask;
  expect(s.store.getState().session?.epoch).toBe(2);
  expect(s.store.getState().turn).toBeNull();
  expect(s.store.getState().error).toBeNull();
});

it("invalidates an in-flight whole-step acknowledgement on interruption", async () => {
  const s = setup();
  let oldResolve!: (response: Response) => void;
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith("/lesson-delivery"))
      return new Promise<Response>((r) => {
        oldResolve = r;
      });
    return Response.json(s.interrupted);
  });
  vi.stubGlobal("fetch", fetcher);
  const delivery = s.store.getState().deliver();
  await s.store.getState().interrupt();
  oldResolve(
    Response.json({
      session: s.session,
      turn: { ...s.turn, acknowledgedIndex: 0 },
    }),
  );
  await delivery;
  expect(s.store.getState().session?.epoch).toBe(2);
  expect(s.store.getState().turn).toBeNull();
});

it("interrupts an ambiguously failed question rather than retrying the old teaching request", async () => {
  const s = setup(false);
  const fetcher = vi.fn<
    (url: string, init: { body: string }) => Promise<Response>
  >(async (url) => {
    if (url.endsWith("/lesson-turns"))
      throw new TypeError("connection lost after acceptance");
    if (url.endsWith("/interrupt")) return Response.json(s.interrupted);
    throw Error("Unexpected request");
  });
  vi.stubGlobal("fetch", fetcher);
  await s.store.getState().ask("Explain TCP congestion control");
  expect(s.store.getState().retry).not.toBeNull();
  const original = JSON.parse(fetcher.mock.calls[0][1].body);
  await s.store.getState().beginListening();
  expect(fetcher.mock.calls[1][0]).toContain("/interrupt");
  expect(JSON.parse(fetcher.mock.calls[1][1].body).pendingRequestId).toBe(
    original.requestId,
  );
  expect(s.store.getState().retry).toBeNull();
});

it("retains an uncertain prefix and retries reconciliation using the original idempotency key", async () => {
  const s = setup();
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockResolvedValueOnce(Response.json(s.interrupted));
  vi.stubGlobal("fetch", fetcher);
  await expect(s.store.getState().interrupt()).rejects.toThrow("offline");
  expect(s.store.getState().phase).toBe("ERROR");
  expect(s.store.getState().retry).not.toBeNull();
  await s.store.getState().ask("Unsafe before reconciliation");
  expect(fetcher).toHaveBeenCalledTimes(1);
  await s.store.getState().retry!();
  expect(fetcher.mock.calls[0][1].body).toBe(fetcher.mock.calls[1][1].body);
  expect(s.store.getState().retry).toBeNull();
  expect(s.store.getState().session?.epoch).toBe(2);
});

it("resumes under a fresh turn while retaining the canonical board and original lesson", async () => {
  const s = setup();
  s.store.setState({ session: s.interrupted, turn: null });
  const resumed = { ...s.turn, turnId: "resumed-turn", epoch: 3 };
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(
      Response.json({
        session: { ...s.interrupted, epoch: 3, activeTurnId: resumed.turnId },
        turn: resumed,
      }),
    ),
  );
  await s.store.getState().resume();
  expect(s.store.getState().turn?.turnId).toBe("resumed-turn");
  expect(s.store.getState().session?.board).toEqual(s.session.board);
});

it("interrupts a pending automatic resume and discards its late response", async () => {
  const s = setup();
  s.store.setState({ session: s.interrupted, turn: null });
  let completeResume!: (response: Response) => void;
  const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(
    (url) => {
      if (url.endsWith("/resume"))
        return new Promise((complete) => {
          completeResume = complete;
        });
      return Promise.resolve(Response.json({ ...s.interrupted, epoch: 3 }));
    },
  );
  vi.stubGlobal("fetch", fetcher);
  const resume = s.store.getState().resume();
  await s.store.getState().resume();
  expect(fetcher).toHaveBeenCalledOnce();
  const accepted = JSON.parse(fetcher.mock.calls[0][1].body as string);
  await s.store.getState().beginListening();
  expect(fetcher.mock.calls[0][1].signal?.aborted).toBe(true);
  expect(
    JSON.parse(fetcher.mock.calls[1][1].body as string).pendingRequestId,
  ).toBe(accepted.requestId);
  completeResume(
    Response.json({
      session: { ...s.interrupted, epoch: 3, activeTurnId: s.turn.turnId },
      turn: { ...s.turn, epoch: 3 },
    }),
  );
  await resume;
  expect(s.store.getState().turn).toBeNull();
  expect(s.store.getState().session?.activeTurnId).toBeNull();
  expect(s.store.getState().capturing).toBe(true);
});

it("coalesces repeated reconciliation retries before permitting a new turn", async () => {
  const s = setup();
  let resolve!: (response: Response) => void;
  const fetcher = vi
    .fn()
    .mockRejectedValueOnce(new TypeError("offline"))
    .mockImplementationOnce(
      () =>
        new Promise<Response>((r) => {
          resolve = r;
        }),
    );
  vi.stubGlobal("fetch", fetcher);
  await expect(s.store.getState().interrupt()).rejects.toThrow();
  const retry = s.store.getState().retry!;
  const one = retry(),
    two = retry();
  expect(fetcher).toHaveBeenCalledTimes(2);
  resolve(Response.json(s.interrupted));
  await Promise.all([one, two]);
  expect(s.store.getState().retry).toBeNull();
  expect(s.store.getState().session?.epoch).toBe(2);
});

it("keeps failed capture in ERROR when a late listening acknowledgement arrives", async () => {
  const s = setup();
  let resolve!: (response: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(
      () =>
        new Promise<Response>((r) => {
          resolve = r;
        }),
    ),
  );
  const gate = s.store.getState().beginListening();
  s.store.getState().finishListening(true);
  resolve(Response.json({ ...s.interrupted, state: "LISTENING" }));
  await gate;
  expect(s.store.getState().phase).toBe("ERROR");
  const next = s.store.getState().beginListening();
  await next;
  s.store.getState().finishListening();
  expect(s.store.getState().capturing).toBe(false);
  expect(s.store.getState().phase).toBe("INTERRUPTED");
});

it("snaps only due strokes to completion and rejects all future animation work", () => {
  const data = JSON.parse(
    readFileSync(
      resolve(process.cwd(), "../../fixtures/timeline.json"),
      "utf8",
    ),
  );
  const timeline = timelineSchema.parse(data.valid[0]),
    store = createBoardStore();
  const executor = new BoardTimelineExecutor(emptyBoard(), timeline, store);
  const first = timeline.events[0],
    time = first.startTimeSeconds + first.durationSeconds / 2;
  executor.advance(time);
  expect(store.getState().progress[first.objectId!]).toBeCloseTo(0.5);
  executor.interrupt(time);
  expect(store.getState().progress[first.objectId!]).toBe(1);
  const snapshot = store.getState().document;
  executor.advance(timeline.durationSeconds);
  expect(store.getState().document).toEqual(snapshot);
  expect(snapshot.appliedCommands).toHaveLength(
    timeline.events.filter((e) => e.startTimeSeconds <= time).length,
  );
});
