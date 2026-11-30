import { expect, test } from "@playwright/test";

test.use({
  launchOptions: {
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
    ],
  },
});

test("MediaRecorder audio becomes an editable question and reaches teaching", async ({
  page,
}) => {
  let uploaded = false;
  await page.route("**/api/voice/transcribe?**", async (route) => {
    const request = route.request();
    expect(request.headers()["content-type"]).toContain("audio/webm");
    expect(request.postDataBuffer()!.length).toBeGreaterThan(100);
    expect(request.url()).toContain("language=hinglish");
    expect(request.headers()["api-subscription-key"]).toBeUndefined();
    uploaded = true;
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.fulfill({
      json: {
        protocolVersion: "voice.v1",
        transcript: "Explain binary tree",
        languageCode: "hi-IN",
        provider: "sarvam",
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
  const talk = page.getByRole("button", { name: "Hold to talk", exact: true });
  await expect(talk).toBeEnabled();
  await talk.focus();
  await page.keyboard.down("Space");
  await expect(
    page.getByLabel("Voice input").getByRole("status"),
  ).toContainText("Recording");
  // Collect a real encoded MediaRecorder chunk from Chromium's synthetic microphone.
  await page.waitForTimeout(600);
  await page.keyboard.up("Space");
  await expect(
    page.getByLabel("Voice input").getByRole("status"),
  ).toContainText("Processing");
  await expect(page.getByLabel("Recognized transcript")).toContainText(
    "Explain binary tree",
  );
  expect(uploaded).toBe(true);
  const question = page.getByRole("textbox", {
    name: "Question or check answer",
  });
  await expect(question).toHaveValue("Explain binary tree");
  await question.fill("Explain binary tree please");
  const sent = page.waitForRequest(
    (request) =>
      request.url().endsWith("/lesson-turns") && request.method() === "POST",
  );
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  expect((await sent).postDataJSON().question).toBe(
    "Explain binary tree please",
  );
  await expect(
    page.getByRole("button", { name: "Show next segment" }),
  ).toBeEnabled();
});

test("permission denial preserves working text fallback", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Denied", "NotAllowedError");
    };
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
  const talk = page.getByRole("button", { name: "Hold to talk", exact: true });
  await expect(talk).toBeEnabled();
  await talk.focus();
  await page.keyboard.down("Space");
  await expect(page.getByLabel("Voice input").getByRole("alert")).toContainText(
    "permission denied",
  );
  await page.keyboard.up("Space");
  await page
    .getByRole("textbox", { name: "Question or check answer" })
    .fill("Explain binary tree");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Show next segment" }),
  ).toBeEnabled();
});

test("silence errors and cancelled uploads leave typed draft intact", async ({
  page,
}) => {
  let respond!: () => void;
  let entered = false;
  await page.route("**/api/voice/transcribe?**", async (route) => {
    entered = true;
    await new Promise<void>((resolve) => {
      respond = resolve;
    });
    await route
      .fulfill({
        json: {
          protocolVersion: "voice.v1",
          transcript: "stale transcript",
          languageCode: null,
          provider: "sarvam",
        },
      })
      .catch(() => {});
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
  const question = page.getByRole("textbox", {
    name: "Question or check answer",
  });
  await question.fill("My typed draft");
  const talk = page.getByRole("button", { name: "Hold to talk", exact: true });
  await expect(talk).toBeEnabled();
  await talk.focus();
  await page.keyboard.down("Space");
  await expect(
    page.getByLabel("Voice input").getByRole("status"),
  ).toContainText("Recording");
  await page.waitForTimeout(400);
  await page.keyboard.up("Space");
  await expect.poll(() => entered).toBe(true);
  await page.getByRole("button", { name: "Cancel voice input" }).click();
  respond();
  await expect(
    page.getByLabel("Voice input").getByRole("status"),
  ).toContainText("Ready");
  await expect(question).toHaveValue("My typed draft");
  await expect(page.getByLabel("Recognized transcript")).toHaveCount(0);
  await page.unroute("**/api/voice/transcribe?**");
  await page.route("**/api/voice/transcribe?**", (route) =>
    route.fulfill({
      status: 422,
      json: {
        error: {
          code: "voice_silence",
          message: "No speech recognized. Try again.",
          retryable: false,
        },
      },
    }),
  );
  await talk.focus();
  await page.keyboard.down("Space");
  await expect(
    page.getByLabel("Voice input").getByRole("status"),
  ).toContainText("Recording");
  await page.waitForTimeout(400);
  await page.keyboard.up("Space");
  await expect(page.getByLabel("Voice input").getByRole("alert")).toContainText(
    "No speech recognized",
  );
  await expect(question).toHaveValue("My typed draft");
});
