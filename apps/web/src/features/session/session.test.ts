import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi, afterEach } from "vitest";
import {
  segmentPlanSchema,
  sessionSchema,
  teachingContextSchema,
  turnSchema,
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
