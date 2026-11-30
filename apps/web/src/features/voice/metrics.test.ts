import { expect, it, vi } from "vitest";
import { PipelineMetrics, summarizeMetrics } from "./metrics";

it("measures actual first playing and step gaps once, ignoring pause resumes", () => {
  let time = 100;
  const log = new PipelineMetrics(() => time);
  log.beginTurn();
  time = 600;
  log.audioStarted("one");
  time = 900;
  log.audioStarted("one");
  time = 1200;
  log.audioEnded();
  time = 1250;
  log.audioStarted("two");
  expect(log.snapshot()).toEqual([
    { stage: "first_audio", durationMs: 500, outcome: "ok" },
    { stage: "step_gap", durationMs: 50, outcome: "ok" },
  ]);
  log.audioEnded();
  log.stop();
  time = 2000;
  log.audioStarted("three");
  expect(log.snapshot()).toHaveLength(2);
});

it("bounds numeric samples, separates failures/cancellation and cleans subscriptions", async () => {
  let time = 0;
  const log = new PipelineMetrics(() => time),
    notify = vi.fn();
  const dispose = log.subscribe(notify);
  await log.measure("tts", async () => {
    time = 20;
  });
  const abort = new AbortController();
  await expect(
    log.measure(
      "tts",
      async () => {
        time = 40;
        abort.abort();
        throw Error("private");
      },
      abort.signal,
    ),
  ).rejects.toThrow();
  await expect(
    log.measure("tts", async () => {
      throw Error("private");
    }),
  ).rejects.toThrow();
  expect(summarizeMetrics(log.snapshot())[0]).toEqual({
    stage: "tts",
    count: 1,
    failures: 1,
    cancelled: 1,
    p50: 20,
    p95: 20,
  });
  dispose();
  const calls = notify.mock.calls.length;
  for (let i = 0; i < 300; i++) log.record("sync_error", i);
  log.record("stt", NaN);
  expect(log.snapshot()).toHaveLength(256);
  expect(notify).toHaveBeenCalledTimes(calls);
  expect(JSON.stringify(log.snapshot())).not.toContain("private");
  log.reset();
  expect(log.snapshot()).toEqual([]);
});
