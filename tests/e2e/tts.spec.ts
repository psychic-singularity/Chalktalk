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
      character_start_times_seconds: characters.map(
        (_, i) => i / characters.length,
      ),
      character_end_times_seconds: characters.map(
        (_, i) => (i + 1) / characters.length,
      ),
    };
    await route.fulfill({
      json: {
        protocolVersion: "synthesis.v1",
        mimeType: "audio/mpeg",
        provider: "elevenlabs",
        audio_base64: silentMp3,
        alignment,
        normalized_alignment: alignment,
      },
    });
  });
  await page.goto("/");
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
  expect(narrations).toHaveLength(1);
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
  ).toBeEnabled();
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
