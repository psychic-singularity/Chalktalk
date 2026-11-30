import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

// Export authored compiler scenes first: python -m tests.test_visual_polish (apps/api).
const enabled = process.env.POLISH_E2E === "1";
const scenes = enabled
  ? JSON.parse(readFileSync(resolve(".cache/polish-scenes.json"), "utf8"))
  : {};

for (const name of ["Binary search array", "BFS", "DFS"]) {
  test(`polish: ${name} remains readable, bounded and overlap-free`, async ({
    page,
  }) => {
    test.skip(
      !enabled,
      "Requires exported authored compiler scenes; no live services.",
    );
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/dev/whiteboard");
    for (const board of scenes[name]) {
      await page.getByLabel("Board snapshot JSON").fill(JSON.stringify(board));
      await page
        .getByRole("button", { name: "Restore snapshot", exact: true })
        .click();
      await expect(page.getByTestId("layout-summary")).toHaveText(
        "No unintended overlaps.",
      );
      await expect(page.locator("[data-object-id]")).toHaveCount(
        board.objects.length,
      );
      const clipped = await page
        .locator('[data-object-kind="text"] text')
        .evaluateAll(
          (nodes) =>
            nodes.filter((node) => {
              const box = (node as SVGGraphicsElement).getBBox();
              const clip = node
                .closest("[data-object-id]")!
                .querySelector("clipPath rect")!;
              return (
                box.x < Number(clip.getAttribute("x")) - 2 ||
                box.y < Number(clip.getAttribute("y")) - 2 ||
                box.x + box.width >
                  Number(clip.getAttribute("x")) +
                    Number(clip.getAttribute("width")) +
                    2 ||
                box.y + box.height >
                  Number(clip.getAttribute("y")) +
                    Number(clip.getAttribute("height")) +
                    2
              );
            }).length,
        );
      expect(clipped).toBe(0);
    }
    if (name === "Binary search array") {
      await expect(
        page.locator("svg").getByText("MID", { exact: true }),
      ).toBeVisible();
      await expect(
        page.locator("svg").getByText("index 2", { exact: true }),
      ).toBeVisible();
    }
    await page
      .getByRole("button", { name: "Fit diagram", exact: true })
      .click();
    await page
      .getByRole("img", { name: "Interactive whiteboard" })
      .screenshot({ path: `.cache/polish-${name.replaceAll(" ", "-")}.png` });
    expect(errors).toEqual([]);
  });
}

test("polish: desktop board dominates and mobile controls remain reachable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto("/");
  await page
    .getByRole("button", { name: "Start session", exact: true })
    .click();
  const board = await page
    .getByRole("region", { name: "Whiteboard engine" })
    .boundingBox();
  const conversation = await page
    .getByLabel("Lesson conversation")
    .boundingBox();
  expect(board!.width / (board!.width + conversation!.width)).toBeGreaterThan(
    0.7,
  );
  expect(conversation!.x).toBeGreaterThan(board!.x + board!.width);
  await page.screenshot({ path: ".cache/polish-desktop.png", fullPage: true });
  await page
    .getByRole("checkbox", {
      name: "Speak new lessons automatically when the first segment is ready",
    })
    .uncheck();
  await page
    .getByRole("textbox", { name: "Question or check answer" })
    .fill("Explain binary search in Hinglish");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await page
    .getByRole("button", { name: "Show next segment", exact: true })
    .click();
  await expect(
    page.locator('[data-object-kind="rectangle"]').first(),
  ).toBeVisible();
  await page.screenshot({ path: ".cache/polish-active.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("button", { name: "Hold to talk", exact: true }),
  ).toBeEnabled();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: ".cache/polish-mobile.png", fullPage: true });
});
