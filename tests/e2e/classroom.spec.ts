import { expect, test } from "@playwright/test";

test("classroom reaches FastAPI through the Next.js rewrite", async ({
  page,
}) => {
  const responsePromise = page.waitForResponse("**/api/v1/health");
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Welcome to the classroom." }),
  ).toBeVisible();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok", mode: "fixture" });
  await expect(
    page.getByRole("status").filter({ hasText: "Backend" }),
  ).toHaveText("Backend connected · fixture mode");
  await page.getByRole("button", { name: "Check connection" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Backend" }),
  ).toHaveText("Backend connected · fixture mode");
});

test("classroom offers recovery when the API cannot be reached", async ({
  page,
}) => {
  await page.route("**/api/v1/health", (route) =>
    route.fulfill({ status: 503, body: "unavailable" }),
  );
  await page.goto("/");
  await expect(
    page.getByRole("status").filter({ hasText: "Backend" }),
  ).toContainText("Backend unavailable");
  await expect(
    page.getByRole("button", { name: "Check connection" }),
  ).toBeEnabled();
});
