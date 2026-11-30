import { expect, test } from "@playwright/test";

test("silent circle fixture measures twenty foreground media-clock dispatches", async ({
  page,
}) => {
  let providerRequests = 0;
  page.on("request", (request) => {
    if (request.url().includes("/api/voice/synthesize")) providerRequests++;
  });
  await page.goto("/sync-demo");
  await page.getByLabel("Demonstration mode").selectOption("synthetic");
  await expect(
    page.getByText(/Silent synthetic timing fixture:/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Play circle demonstration" }).click();
  await expect(page.getByRole("status")).toHaveText("Demonstration playing.");
  await expect(
    page.locator('[data-object-id="circle-circumference"]'),
  ).toBeVisible();
  await expect(page.getByLabel("Synchronization measurements")).toHaveAttribute(
    "data-measured-events",
    "20",
    { timeout: 10000 },
  );
  const error = Number(
    await page
      .getByLabel("Synchronization measurements")
      .getAttribute("data-max-error-ms"),
  );
  const p95 = Number(
    await page
      .getByLabel("Synchronization measurements")
      .getAttribute("data-p95-error-ms"),
  );
  expect(Number.isFinite(error)).toBe(true);
  expect(Number.isFinite(p95)).toBe(true);
  expect(error).toBeLessThanOrEqual(150);
  await expect(page.locator("[data-object-id]")).toHaveCount(3);
  await expect(page.getByRole("status")).toHaveText("Demonstration idle.");
  expect(providerRequests).toBe(0);
  console.log(
    `M4 silent circle: 20 dispatches, P95 ${p95.toFixed(3)} ms, maximum media-clock error ${error.toFixed(3)} ms`,
  );
});

test("circle snapshot seeking, pause, cancellation and replay use the production player", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/sync-demo");
  await page.getByLabel("Demonstration mode").selectOption("synthetic");
  await page.getByRole("button", { name: "Play circle demonstration" }).click();
  await expect(
    page.locator('[data-object-id="circle-circumference"]'),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pause demonstration" }).click();
  await expect(page.getByRole("status")).toHaveText("Demonstration paused.");
  const progress = await page
    .locator('[data-object-id="circle-circumference"]')
    .innerHTML();
  // A deliberately elapsed wall interval must not move paused audio-driven strokes.
  await page.waitForTimeout(300);
  expect(
    await page.locator('[data-object-id="circle-circumference"]').innerHTML(),
  ).toBe(progress);
  await page.getByLabel("Seek to seconds").fill("2.7");
  await page.getByRole("button", { name: "Seek demonstration" }).click();
  await expect(page.locator("[data-object-id]")).toHaveCount(3);
  await page.getByLabel("Seek to seconds").fill("0");
  await page.getByRole("button", { name: "Seek demonstration" }).click();
  await expect(page.locator("[data-object-id]")).toHaveCount(0);
  await page.getByRole("button", { name: "Resume demonstration" }).click();
  await expect(
    page.locator('[data-object-id="circle-circumference"]'),
  ).toBeVisible();
  await page.getByRole("button", { name: "Stop demonstration" }).click();
  await expect(page.locator("[data-object-id]")).toHaveCount(0);
  await page.waitForTimeout(300);
  await expect(page.locator("[data-object-id]")).toHaveCount(0);
  await page.getByRole("button", { name: "Play circle demonstration" }).click();
  await expect(page.getByLabel("Synchronization measurements")).toHaveAttribute(
    "data-measured-events",
    "20",
    { timeout: 10000 },
  );
  await expect(page.locator("[data-object-id]")).toHaveCount(3);
  await page.getByRole("link", { name: "Return to classroom" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome to the classroom." }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
