import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  segmentPlanSchema,
  sessionSchema,
  teachingContextSchema,
  turnSchema,
  prefetchSchema,
  lessonStateSchema,
} from "./schema";
import { createSessionStore } from "./store";

const fixtures = JSON.parse(
  readFileSync(resolve(process.cwd(), "../../fixtures/teaching.json"), "utf8"),
);
describe("M2 shared network contracts", () => {
  for (const [name, schema] of [
    ["plan", segmentPlanSchema],
    ["session", sessionSchema],
    ["turn", turnSchema],
  ] as const) {
    it(`${name} agrees on shared valid/invalid envelopes`, () => {
      for (const value of fixtures[name].valid)
        expect(schema.safeParse(value).success).toBe(true);
      for (const value of fixtures[name].invalid)
        expect(schema.safeParse(value).success).toBe(false);
    });
  }
});

afterEach(() => vi.unstubAllGlobals());
it("M2.1 plan and context agree on shared valid/invalid envelopes", () => {
  const data = JSON.parse(
    readFileSync(
      resolve(process.cwd(), "../../fixtures/teaching-m21.json"),
      "utf8",
    ),
  );
  for (const [key, schema] of [
    ["plan", segmentPlanSchema],
    ["context", teachingContextSchema],
  ] as const) {
    for (const payload of data[key].valid)
      expect(schema.safeParse(payload).success).toBe(true);
    for (const payload of data[key].invalid)
      expect(schema.safeParse(payload).success).toBe(false);
  }
});

it("retains the mutation request ID across an ambiguous network failure", async () => {
  const bodies: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, init) => {
      bodies.push(init.body);
      if (bodies.length === 1) throw new Error("Network unavailable");
      return Response.json(fixtures.session.valid[0]);
    }),
  );
  const store = createSessionStore();
  await store
    .getState()
    .start({ language: "en", pace: "normal", captionsEnabled: true });
  expect(store.getState().session).toBeNull();
  expect(store.getState().retry).not.toBeNull();
  await store.getState().retry!();
  expect(bodies[0]).toBe(bodies[1]);
  expect(store.getState().session?.mode).toBe("fixture");
});

it("a malformed network board never reaches the renderer", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      Response.json({
        ...fixtures.session.valid[0],
        board: { objects: "bad" },
      }),
    ),
  );
  const store = createSessionStore();
  await store
    .getState()
    .start({ language: "en", pace: "normal", captionsEnabled: true });
  expect(store.getState().session).toBeNull();
  expect(store.getState().board.getState().document.objects).toEqual([]);
});

it("accepts question and delivery bundles without sequential canonical GETs and deduplicates timing samples", async () => {
  const session = sessionSchema.parse(fixtures.session.valid[0]),
    turn = turnSchema.parse(fixtures.turn.valid[0]);
  const timed = {
    ...turn,
    acknowledgedIndex: -1,
    timings: [
      {
        segmentIndex: 0,
        generationMs: 310,
        llmMs: 290,
        prefetched: false,
        outcome: "ready" as const,
      },
    ],
  };
  const active = {
    ...session,
    epoch: turn.epoch,
    mode: turn.mode,
    activeTurnId: turn.turnId,
  };
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith("/lesson-turns"))
      return Response.json({ session: active, turn: timed });
    if (url.endsWith("/lesson-delivery"))
      return Response.json({
        session: active,
        turn: { ...timed, acknowledgedIndex: 0 },
      });
    throw Error("Unexpected sequential request");
  });
  vi.stubGlobal("fetch", fetcher);
  const store = createSessionStore();
  store.setState({ session: { ...session, activeTurnId: null } });
  await store.getState().ask("Explain binary tree");
  expect(store.getState().error).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
  await store.getState().deliver();
  expect(store.getState().error).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(
    store
      .getState()
      .metrics.snapshot()
      .filter((s) => s.stage === "llm"),
  ).toHaveLength(1);
});

it("matches shared prefetch, bundled update and timing contracts", () => {
  const fixture = JSON.parse(
    readFileSync(
      resolve(process.cwd(), "../../fixtures/pipeline.json"),
      "utf8",
    ),
  );
  for (const [key, schema] of [
    ["prefetch", prefetchSchema],
    ["turn", turnSchema],
    ["lessonUpdate", lessonStateSchema],
  ] as const) {
    fixture[key].valid.forEach((value: unknown) =>
      expect(schema.safeParse(value).success).toBe(true),
    );
    fixture[key].invalid.forEach((value: unknown) =>
      expect(schema.safeParse(value).success).toBe(false),
    );
  }
});

it("discards failed-turn reconciliation if its session is replaced while the snapshot GET is pending", async () => {
  const session = sessionSchema.parse(fixtures.session.valid[0]),
    turn = turnSchema.parse(fixtures.turn.valid[0]);
  const oldSession = { ...session, activeTurnId: turn.turnId };
  let resolve!: (response: Response) => void;
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        ...turn,
        status: "failed",
        error: { code: "failed", message: "Old failure", retryable: false },
      }),
    )
    .mockImplementationOnce(
      () =>
        new Promise<Response>((r) => {
          resolve = r;
        }),
    );
  vi.stubGlobal("fetch", fetcher);
  const store = createSessionStore();
  store.setState({ session: oldSession, turn });
  const poll = store.getState().poll(new AbortController().signal);
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  store.setState({
    session: { ...session, id: "replacement-session" },
    turn: null,
  });
  resolve(Response.json(oldSession));
  await poll;
  expect(store.getState().session?.id).toBe("replacement-session");
  expect(store.getState().turn).toBeNull();
  expect(store.getState().error).toBeNull();
});
