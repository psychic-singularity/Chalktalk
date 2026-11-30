import { expect, test } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

type BrowserSamples = {
  submitted: number;
  playing: { at: number; id: number }[];
  ended: { at: number; id: number }[];
};
type Result = {
  lesson: string;
  language: string;
  repetition: number;
  firstAudioMs: number;
  gapsMs: number[];
  clips: number;
  synthesisRequests: number;
  maxConcurrentSynthesis: number;
  apiRequests: number;
  instrumentation?: string[][];
};

test("controlled lesson pipeline benchmark", async ({ page, request }) => {
  test.setTimeout(180000);
  test.skip(
    !process.env.PIPELINE_BENCHMARK,
    "Explicit local benchmark server required",
  );
  const results: Result[] = [];
  const repetitions = Number(process.env.PIPELINE_BENCHMARK_REPETITIONS ?? 3);
  expect(
    Number.isInteger(repetitions) && repetitions >= 1 && repetitions <= 3,
  ).toBe(true);
  const samplesBefore = await request
    .get("http://127.0.0.1:8013/benchmark/samples")
    .then((r) => r.json());
  await page.addInitScript(() => {
    const target = window as typeof window & { __pipeline: BrowserSamples };
    target.__pipeline = { submitted: 0, playing: [], ended: [] };
    document.addEventListener(
      "submit",
      () => {
        target.__pipeline.submitted = performance.now();
      },
      true,
    );
    const seen = new WeakMap<HTMLMediaElement, number>();
    const original = HTMLMediaElement.prototype.play;
    let sequence = 0;
    HTMLMediaElement.prototype.play = function () {
      if (!seen.has(this)) {
        const id = ++sequence;
        seen.set(this, id);
        this.addEventListener("playing", () =>
          target.__pipeline.playing.push({ at: performance.now(), id }),
        );
        this.addEventListener("ended", () =>
          target.__pipeline.ended.push({ at: performance.now(), id }),
        );
      }
      return original.call(this);
    };
  });
  for (let repetition = 0; repetition < repetitions; repetition++) {
    for (const [lesson, language] of [
      ["Explain binary tree", "en"],
      ["Explain Pythagorean theorem step by step", "en"],
      ["Explain binary search in Hinglish", "hinglish"],
    ]) {
      let synthesisRequests = 0,
        concurrent = 0,
        maxConcurrentSynthesis = 0,
        apiRequests = 0;
      const onRequest = (event: import("@playwright/test").Request) => {
        if (event.url().includes("/api/")) apiRequests++;
        if (event.url().includes("/api/voice/synthesize")) {
          synthesisRequests++;
          concurrent++;
          maxConcurrentSynthesis = Math.max(maxConcurrentSynthesis, concurrent);
        }
      };
      const onComplete = (event: import("@playwright/test").Request) => {
        if (event.url().includes("/api/voice/synthesize")) concurrent--;
      };
      page.on("request", onRequest);
      page.on("requestfinished", onComplete);
      page.on("requestfailed", onComplete);
      await page.goto("/");
      await page
        .getByRole("combobox", { name: "Language", exact: true })
        .selectOption(language);
      await page
        .getByRole("button", { name: "Start session", exact: true })
        .click();
      await page
        .getByRole("textbox", { name: "Question or check answer" })
        .fill(lesson);
      await page.getByRole("button", { name: "Ask", exact: true }).click();
      const audio = page.getByLabel("Tutor audio");
      // Remove human reaction time from baseline's legacy manual playback mode.
      // Optimized runs may start automatically; click only if the control is enabled.
      const play = audio.getByRole("button", {
        name: "Play lesson audio",
        exact: true,
      });
      await expect
        .poll(
          async () =>
            (await page.evaluate(
              () =>
                (window as typeof window & { __pipeline: BrowserSamples })
                  .__pipeline.playing.length,
            )) > 0 || (await play.isEnabled()),
        )
        .toBe(true);
      if (await play.isEnabled()) await play.click();
      await expect
        .poll(
          async () =>
            page.evaluate(
              () =>
                (window as typeof window & { __pipeline: BrowserSamples })
                  .__pipeline.ended.length,
            ),
          { timeout: 45000 },
        )
        .toBeGreaterThan(0);
      await expect(
        page.getByRole("button", { name: "Save preferences", exact: true }),
      ).toBeEnabled({ timeout: 45000 });
      const sample = await page.evaluate(
        () =>
          (window as typeof window & { __pipeline: BrowserSamples }).__pipeline,
      );
      expect(sample.playing.length).toBe(sample.ended.length);
      const gapsMs = sample.playing
        .slice(1)
        .map((entry, index) => entry.at - sample.ended[index].at);
      expect(gapsMs.every(Number.isFinite)).toBe(true);
      const result: Result = {
        lesson,
        language,
        repetition,
        firstAudioMs: sample.playing[0].at - sample.submitted,
        gapsMs,
        clips: sample.playing.length,
        synthesisRequests,
        maxConcurrentSynthesis,
        apiRequests,
        instrumentation: await page
          .locator("details")
          .filter({
            has: page.getByText("Playback timing measurements", {
              exact: true,
            }),
          })
          .locator("tbody tr")
          .evaluateAll((rows) =>
            rows.map((row) =>
              Array.from(
                row.querySelectorAll("td"),
                (cell) => cell.textContent?.trim() ?? "",
              ),
            ),
          ),
      };
      expect(result.firstAudioMs).toBeGreaterThan(0);
      expect(result.synthesisRequests).toBe(result.clips);
      expect(result.maxConcurrentSynthesis).toBeLessThanOrEqual(2);
      results.push(result);
      console.log(JSON.stringify(result));
      page.off("request", onRequest);
      page.off("requestfinished", onComplete);
      page.off("requestfailed", onComplete);
    }
  }
  const samplesAfter = await request
    .get("http://127.0.0.1:8013/benchmark/samples")
    .then((r) => r.json());
  const totalClips = results.reduce((sum, result) => sum + result.clips, 0);
  expect(samplesAfter.ttsCalls - samplesBefore.ttsCalls).toBe(totalClips);
  expect(samplesAfter.llmCalls - samplesBefore.llmCalls).toBe(totalClips);
  const label = process.env.PIPELINE_BENCHMARK;
  const directory = resolve(process.cwd(), ".cache/pipeline-benchmark");
  mkdirSync(directory, { recursive: true });
  writeFileSync(
    resolve(directory, `${label}.json`),
    JSON.stringify(
      {
        label,
        provenance:
          "Controlled artificial LLM250ms/TTS400ms/wire30ms, authored fixtures and real Chromium silent MP3; not live provider latency.",
        capturedAt: new Date().toISOString(),
        results,
        samplesBefore,
        samplesAfter,
      },
      null,
      2,
    ),
  );
});
