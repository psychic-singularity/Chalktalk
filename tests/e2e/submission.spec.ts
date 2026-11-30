import { expect, test } from "@playwright/test";

test("submission starts keyless and retains text teaching with clear speech errors", async ({
  page,
}) => {
  test.skip(
    process.env.SUBMISSION_E2E !== "1",
    "Requires the isolated keyless Compose stack.",
  );
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Welcome to the classroom." }),
  ).toBeVisible();
  expect((await page.request.get("/api/v1/health")).ok()).toBe(true);
  await page
    .getByRole("checkbox", {
      name: "Speak new lessons automatically when the first segment is ready",
    })
    .uncheck();
  await page
    .getByRole("button", { name: "Start session", exact: true })
    .click();
  await expect(page.getByText("Demo", { exact: false }).first()).toBeVisible();
  await page
    .getByRole("textbox", { name: "Question or check answer" })
    .fill("Explain binary search");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page
    .getByRole("button", { name: "Show next segment", exact: true })
    .click();
  await expect(page.locator("[data-object-id]").first()).toBeVisible();
  await page
    .getByRole("button", { name: "Play lesson audio", exact: true })
    .click();
  await expect(page.getByLabel("Tutor audio").getByRole("alert")).toContainText(
    "key not set (ELEVENLABS_API_KEY)",
  );
  const voice = await page.request.post("/api/voice/transcribe", {
    data: Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1]),
    headers: { "Content-Type": "audio/webm" },
  });
  expect(voice.status()).toBe(503);
  expect((await voice.json()).error.message).toContain(
    "key not set (SARVAM_API_KEY)",
  );
  await expect(
    page.getByRole("heading", { name: "Binary search" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
  const variant =
    process.env.SUBMISSION_VARIANT === "with-env" ? "with-env" : "no-env";
  await page.screenshot({
    path: `.cache/submission-${variant}.png`,
    fullPage: true,
  });
});
