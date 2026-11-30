import { expect, test } from "@playwright/test";

// Authored silent MPEG-1 Layer III frames (128 kb/s, 44.1 kHz), generated only in memory.
// No recording, provider-generated audio or speech-quality claim.
const frame = Buffer.alloc(417);
frame.set([0xff, 0xfb, 0x90, 0x00]);
const silentMp3 = Buffer.concat(
  Array.from({ length: 100 }, () => frame),
).toString("base64");

test("audio restriction recovery, real MP3 playback and ordered whole-step delivery", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = HTMLMediaElement.prototype.play;
    let blocked = false;
    HTMLMediaElement.prototype.play = function () {
      if (!blocked) {
        blocked = true;
        return Promise.reject(
          new DOMException("Autoplay blocked", "NotAllowedError"),
        );
      }
      return original.call(this);
    };
  });
  const narrations: string[] = [];
  await page.route("**/api/voice/synthesize", async (route) => {
    const body = route.request().postDataJSON();
    narrations.push(body.narration);
    expect(body.cacheable).toBeUndefined();
    expect(route.request().headers()["xi-api-key"]).toBeUndefined();
    const characters = Array.from(body.narration as string);
    const alignment = {
      characters,
      character_start_times_seconds: characters.map(() => 0.8),
      character_end_times_seconds: characters.map(() => 1),
    };
    const timeline = body.segment
      ? {
          protocolVersion: "timeline.v1",
          durationSeconds: 1,
          events: body.segment.operations.map(
            (command: Record<string, unknown>, operationIndex: number) => ({
              actionId: command.commandId,
              objectId: command.id ?? command.objectId ?? null,
              operationIndex,
              startTimeSeconds: 0.8,
              durationSeconds: command.id ? 0.2 : 0,
              command,
            }),
          ),
        }
      : null;
    await route.fulfill({
      json: {
        protocolVersion: "synthesis.v1",
        mimeType: "audio/mpeg",
        provider: "elevenlabs",
        audio_base64: silentMp3,
        alignment,
        normalized_alignment: alignment,
        timeline,
      },
    });
  });
  await page.goto("/");
  await page
    .getByRole("checkbox", {
      name: "Speak new lessons automatically when the first segment is ready",
    })
    .uncheck();
  await page
    .getByRole("button", { name: "Start session", exact: true })
    .click();
  await page
    .getByRole("textbox", { name: "Question or check answer" })
    .fill("Explain Pythagoras");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const audio = page.getByLabel("Tutor audio");
  await expect(
    audio.getByRole("button", { name: "Play lesson audio" }),
  ).toBeEnabled();
  await audio.getByRole("button", { name: "Play lesson audio" }).click();
  await expect(audio.getByRole("status")).toContainText("needs permission");
  await expect(page.locator("[data-object-id]")).toHaveCount(0);
  await audio.getByRole("button", { name: "Resume audio" }).click();
  await expect(audio.getByRole("status")).toContainText("Playing");
  await audio.getByRole("button", { name: "Pause audio" }).click();
  await expect(audio.getByRole("status")).toContainText("paused");
  await expect(page.locator("[data-object-id]")).toHaveCount(0);
  // One successor may already be prefetched; pause does not resynthesize either clip.
  expect(narrations.length).toBeGreaterThanOrEqual(1);
  expect(narrations.length).toBeLessThanOrEqual(2);
  await audio.getByRole("button", { name: "Resume audio" }).click();
  await expect.poll(() => narrations.length).toBe(2);
  await expect(page.getByLabel("Delivered conversation")).toContainText(
    narrations[0],
  );
  await expect(page.locator("[data-object-id]").first()).toBeVisible();
  await audio.getByRole("button", { name: "Stop audio" }).click();
  await expect(audio.getByRole("status")).toContainText("stopped");
  await expect(
    page.getByRole("button", { name: "Show next segment" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Resume lesson", exact: true }),
  ).toBeEnabled();
  await page
    .locator("summary")
    .filter({ hasText: /^Session settings$/ })
    .click();
  await page.getByRole("button", { name: "Start fresh session" }).click();
  await expect(page.locator("[data-object-id]")).toHaveCount(0);
  await expect(
    page.getByLabel("Tutor audio").getByRole("status"),
  ).toContainText("stopped");
});

test("synthesis failure leaves text-only teaching usable", async ({ page }) => {
  await page.route("**/api/voice/synthesize", (route) =>
    route.fulfill({
      status: 429,
      json: {
        error: {
          code: "tts_rate_limit",
          message: "Tutor audio is rate limited. Wait and retry.",
          retryable: true,
        },
      },
    }),
  );
  await page.goto("/");
  await page
    .getByRole("checkbox", {
      name: "Speak new lessons automatically when the first segment is ready",
    })
    .uncheck();
  await page
    .getByRole("button", { name: "Start session", exact: true })
    .click();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  const audio = page.getByLabel("Tutor audio");
  await expect(
    audio.getByRole("button", { name: "Play lesson audio" }),
  ).toBeEnabled();
  await audio.getByRole("button", { name: "Play lesson audio" }).click();
  await expect(audio.getByRole("alert")).toContainText("rate limited");
  await page.getByRole("button", { name: "Show next segment" }).click();
  await expect(page.locator("[data-object-id]").first()).toBeVisible();
});

test("Ask autoplays validated audio and prepares one successor before current speech ends", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const target = window as typeof window & {
      __autoAudio: { playing: number; ended: number };
    };
    target.__autoAudio = { playing: 0, ended: 0 };
    const original = HTMLMediaElement.prototype.play;
    const seen = new WeakSet<HTMLMediaElement>();
    HTMLMediaElement.prototype.play = function () {
      if (!seen.has(this)) {
        seen.add(this);
        this.addEventListener("playing", () => target.__autoAudio.playing++);
        this.addEventListener("ended", () => target.__autoAudio.ended++);
      }
      return original.call(this);
    };
  });
  let requests = 0,
    prefetchedBeforeFirstEnded = false;
  await page.route("**/api/voice/synthesize", async (route) => {
    requests++;
    if (requests === 2)
      prefetchedBeforeFirstEnded = await page.evaluate(() => {
        const sample = (
          window as typeof window & {
            __autoAudio: { playing: number; ended: number };
          }
        ).__autoAudio;
        return sample.playing === 1 && sample.ended === 0;
      });
    const body = route.request().postDataJSON();
    const characters = Array.from(body.narration as string);
    const alignment = {
      characters,
      character_start_times_seconds: characters.map(() => 0.2),
      character_end_times_seconds: characters.map(() => 1),
    };
    await route.fulfill({
      json: {
        protocolVersion: "synthesis.v1",
        mimeType: "audio/mpeg",
        provider: "elevenlabs",
        audio_base64: silentMp3,
        alignment,
        normalized_alignment: null,
        timeline: {
          protocolVersion: "timeline.v1",
          durationSeconds: 1,
          events: body.segment.operations.map(
            (command: Record<string, unknown>, operationIndex: number) => ({
              actionId: command.commandId,
              objectId: command.id ?? command.objectId ?? null,
              operationIndex,
              startTimeSeconds: 0.2,
              durationSeconds: command.id ? 0.2 : 0,
              command,
            }),
          ),
        },
      },
    });
  });
  await page.goto("/");
  await expect(
    page.getByRole("checkbox", {
      name: "Speak new lessons automatically when the first segment is ready",
    }),
  ).toBeChecked();
  await page
    .getByRole("button", { name: "Start session", exact: true })
    .click();
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  // No Play/Resume click: this observes real media events triggered by Ask alone.
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (
            window as typeof window & {
              __autoAudio: { playing: number; ended: number };
            }
          ).__autoAudio.playing,
      ),
    )
    .toBeGreaterThan(0);
  await page
    .locator("summary")
    .filter({ hasText: /^Session settings$/ })
    .click();
  await expect(
    page.getByRole("button", { name: "Save preferences", exact: true }),
  ).toBeEnabled({ timeout: 20000 });
  expect(
    await page.evaluate(
      () =>
        (
          window as typeof window & {
            __autoAudio: { playing: number; ended: number };
          }
        ).__autoAudio,
    ),
  ).toEqual({ playing: 2, ended: 2 });
  expect(requests).toBe(2);
  expect(prefetchedBeforeFirstEnded).toBe(true);
  await expect(page.locator("[data-object-id]")).toHaveCount(9);
  await expect(
    page
      .getByText("Playback timing measurements", { exact: true })
      .locator(".."),
  ).toContainText("Question to first audio");
});
