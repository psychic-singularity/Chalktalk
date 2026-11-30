import { expect, test } from "@playwright/test";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

test("playground is accessible only in a development server", async ({
  request,
}) => {
  const response = await request.get("/dev/whiteboard");
  expect(response.status()).toBe(
    process.env.E2E_PRODUCTION === "1" ? 404 : 200,
  );
});

test.describe("whiteboard development playground", () => {
  test.skip(
    process.env.E2E_PRODUCTION === "1",
    "The playground intentionally returns 404 in production.",
  );

  test("compiled five-letter node labels fit their SVG clipping bounds", async ({
    page,
  }) => {
    const fixtures = JSON.parse(
      readFileSync(resolve("fixtures/visual-compiled.json"), "utf8"),
    );
    const board = fixtures.cases.find(
      (item: { id: string }) => item.id === "label-fit",
    ).stages[0].board;
    await page.goto("/dev/whiteboard");
    await page.getByLabel("Board snapshot JSON").fill(JSON.stringify(board));
    await page
      .getByRole("button", { name: "Restore snapshot", exact: true })
      .click();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByTestId("layout-summary")).toHaveText(
      "No unintended overlaps.",
    );
    const labels = page.locator('[data-object-kind="text"] text');
    await expect(labels).toHaveCount(3);
    expect(await labels.allTextContents()).toEqual(["Start", "Visit", "Queue"]);
    const fit = await labels.evaluateAll((nodes) =>
      nodes.map((node) => {
        const box = (node as SVGGraphicsElement).getBBox();
        const clip = node
          .closest("[data-object-id]")!
          .querySelector("clipPath rect")!;
        const x = Number(clip.getAttribute("x"));
        const y = Number(clip.getAttribute("y"));
        return {
          text: node.textContent,
          bounds: [box.x, box.y, box.width, box.height],
          clip: [
            x,
            y,
            Number(clip.getAttribute("width")),
            Number(clip.getAttribute("height")),
          ],
          fits:
            box.x >= x &&
            box.y >= y &&
            box.x + box.width <= x + Number(clip.getAttribute("width")) &&
            box.y + box.height <= y + Number(clip.getAttribute("height")),
        };
      }),
    );
    expect(fit, JSON.stringify(fit)).toEqual(
      fit.map((label) => ({ ...label, fits: true })),
    );
  });

  test("compiled eight-node graph renders routed edges without layout collisions", async ({
    page,
  }) => {
    const fixtures = JSON.parse(
      readFileSync(resolve("fixtures/visual-compiled.json"), "utf8"),
    );
    const stages = fixtures.cases.find(
      (item: { id: string }) => item.id === "routed-graph",
    ).stages;
    await page.goto("/dev/whiteboard");
    for (const stage of stages) {
      await page
        .getByLabel("Board snapshot JSON")
        .fill(JSON.stringify(stage.board));
      await page
        .getByRole("button", { name: "Restore snapshot", exact: true })
        .click();
      await expect(page.locator("[data-object-id]")).toHaveCount(
        stage.board.objects.length,
      );
      await expect(page.getByTestId("layout-summary")).toHaveText(
        "No unintended overlaps.",
      );
    }
    await expect(page.locator('[data-object-kind="circle"]')).toHaveCount(8);
    await expect(page.locator('[data-object-kind="arrow"]')).toHaveCount(8);
    await expect(page.locator('[data-object-kind="line"]')).toHaveCount(9);
    await page
      .getByLabel("Interactive whiteboard")
      .screenshot({ path: ".cache/routed-graph.png" });
  });

  test("layout gallery renders five diagram families with explicit intent and visible bounds", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/dev/whiteboard");
    for (const [key, count] of [
      ["layoutFlowchart", 11],
      ["layoutTree", 21],
      ["layoutArray", 12],
      ["layoutGeometry", 7],
      ["layoutNetwork", 23],
    ] as const) {
      await page.getByLabel("Example", { exact: true }).selectOption(key);
      await expect(page.locator("[data-object-id]")).toHaveCount(count);
      await expect(page.getByTestId("layout-summary")).toHaveText(
        "No unintended overlaps.",
      );
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
    }
    await page.getByLabel("Show layout bounds").check();
    await expect(
      page.locator("[data-layout-bounds] rect").first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Serialize board", exact: true })
      .click();
    const snapshot = JSON.parse(
      await page.getByLabel("Board snapshot JSON").inputValue(),
    );
    expect(snapshot.layout.groups).toHaveLength(3);
    expect(snapshot.layout.connectors).toHaveLength(9);
    await page
      .getByRole("button", { name: "Restore snapshot", exact: true })
      .click();
    await expect(page.getByTestId("layout-summary")).toHaveText(
      "No unintended overlaps.",
    );
  });

  test("layout diagnostics catch a label moved out of its container", async ({
    page,
  }) => {
    await page.goto("/dev/whiteboard");
    await page
      .getByLabel("Example", { exact: true })
      .selectOption("layoutArray");
    await page.getByLabel("Drawing commands JSON").fill(
      JSON.stringify([
        {
          type: "move_object",
          commandId: "misplace",
          objectId: "array-0-text",
          x: 220,
          y: 430,
        },
      ]),
    );
    await page
      .getByRole("button", { name: "Run commands", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "Layout diagnostics" }),
    ).toContainText("no longer fits inside array-0");
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  });

  test("changing the selected example immediately replaces its commands and diagram", async ({
    page,
  }) => {
    await page.goto("/dev/whiteboard");
    await page
      .getByRole("button", { name: "Run commands", exact: true })
      .click();
    await expect(page.locator('[data-object-id="triangle"]')).toHaveCount(1);

    await page
      .getByLabel("Example", { exact: true })
      .selectOption("binarySearch");
    await expect(page.locator('[data-object-id="bs-title"]')).toContainText(
      "Binary search",
    );
    await expect(page.locator('[data-object-id="triangle"]')).toHaveCount(0);
    expect(
      await page.getByLabel("Drawing commands JSON").inputValue(),
    ).toContain('"id": "cell-4"');

    await page
      .getByLabel("Example", { exact: true })
      .selectOption("neuralNetwork");
    await expect(page.locator('[data-object-id="nn-title"]')).toContainText(
      "neural network",
    );
    await expect(page.locator('[data-object-id="cell-4"]')).toHaveCount(0);
    await expect(page.locator('[data-object-id="output"]')).toHaveCount(1);
    expect(
      await page.getByLabel("Drawing commands JSON").inputValue(),
    ).toContain('"id": "hidden-1"');
    await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  });

  test("all three predefined command sets render diagrams and equations", async ({
    page,
  }) => {
    await page.goto("/dev/whiteboard");
    for (const [example, count] of [
      ["pythagoras", 9],
      ["binarySearch", 17],
      ["neuralNetwork", 16],
    ] as const) {
      await page.getByLabel("Example", { exact: true }).selectOption(example);
      await page
        .getByRole("button", { name: "Load example", exact: true })
        .click();
      await page
        .getByRole("button", { name: "Run commands", exact: true })
        .click();
      await expect(page.locator("[data-object-id]")).toHaveCount(count);
      await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
      if (example !== "binarySearch")
        await expect(page.locator(".katex")).toHaveCount(1);
    }
    await expect(
      page.locator('[data-object-id="hidden-1"] [data-highlight]'),
    ).toBeVisible();
  });

  test("progressive strokes animate and reduced-motion skips them", async ({
    page,
  }) => {
    await page.goto("/dev/whiteboard");
    await page.getByLabel("Drawing commands JSON").fill(
      JSON.stringify([
        {
          type: "draw_circle",
          commandId: "animated",
          id: "animated",
          durationMs: 3000,
          data: { kind: "circle", x: 200, y: 200, radius: 80 },
        },
      ]),
    );
    await page
      .getByRole("button", { name: "Run commands", exact: true })
      .click();
    const circle = page.locator('[data-object-id="animated"] circle');
    await expect(circle).toHaveCSS("animation-name", "board-draw");
    expect(
      parseFloat(
        await circle.evaluate((el) => getComputedStyle(el).strokeDashoffset),
      ),
    ).toBeGreaterThan(0);
    await expect
      .poll(
        async () =>
          parseFloat(
            await circle.evaluate(
              (el) => getComputedStyle(el).strokeDashoffset,
            ),
          ),
        { timeout: 5000 },
      )
      .toBe(0);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(circle).toHaveCSS("animation-name", "none");
    await expect(circle).toHaveCSS("stroke-dashoffset", "0px");
  });

  test("ID mutations, atomic errors and snapshot restoration preserve the board", async ({
    page,
  }) => {
    await page.goto("/dev/whiteboard");
    await page
      .getByRole("button", { name: "Step command", exact: true })
      .click();
    await expect(page.locator("[data-object-id]")).toHaveCount(1);
    await page
      .getByRole("button", { name: "Step command", exact: true })
      .click();
    await expect(page.locator("[data-object-id]")).toHaveCount(2);
    const editor = page.getByLabel("Drawing commands JSON");
    await editor.fill(
      JSON.stringify([
        {
          type: "move_object",
          commandId: "move",
          objectId: "triangle",
          x: 200,
          y: 200,
        },
        {
          type: "highlight_object",
          commandId: "light",
          objectId: "triangle",
          active: true,
        },
      ]),
    );
    await page
      .getByRole("button", { name: "Run commands", exact: true })
      .click();
    await expect(page.locator('[data-object-id="triangle"]')).toHaveAttribute(
      "data-object-revision",
      "3",
    );
    await page
      .getByRole("button", { name: "Serialize board", exact: true })
      .click();
    const saved = await page.getByLabel("Board snapshot JSON").inputValue();
    await editor.fill(
      JSON.stringify([
        { type: "erase_object", commandId: "erase", objectId: "triangle" },
      ]),
    );
    await page
      .getByRole("button", { name: "Run commands", exact: true })
      .click();
    await expect(page.locator("[data-object-id]")).toHaveCount(1);
    await page
      .getByRole("button", { name: "Restore snapshot", exact: true })
      .click();
    await expect(page.locator("[data-object-id]")).toHaveCount(2);
    await expect(page.locator(".board-stroke")).toHaveCount(0);
    await editor.fill(
      '[{"type":"run_code","commandId":"bad","code":"alert(1)"}]',
    );
    await page
      .getByRole("button", { name: "Run commands", exact: true })
      .click();
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await page
      .getByRole("button", { name: "Serialize board", exact: true })
      .click();
    expect(await page.getByLabel("Board snapshot JSON").inputValue()).toBe(
      saved,
    );
    await editor.fill(
      JSON.stringify([
        { type: "clear_board", commandId: "clear", scope: "all" },
      ]),
    );
    await page
      .getByRole("button", { name: "Run commands", exact: true })
      .click();
    await expect(page.locator("[data-object-id]")).toHaveCount(0);
  });

  test("pan, zoom, reset and responsive SVG preserve logical state", async ({
    page,
  }) => {
    await page.goto("/dev/whiteboard");
    const board = page.getByRole("img", {
      name: "Interactive whiteboard",
      exact: true,
    });
    await expect(board).toHaveAttribute("viewBox", "0 0 1200 800");
    await page.getByRole("button", { name: "Zoom in", exact: true }).click();
    expect((await board.getAttribute("viewBox"))?.split(" ")[2]).toBe("960");
    const before = await board.getAttribute("viewBox"),
      box = await board.boundingBox();
    if (!box) throw new Error("Missing board bounds");
    await page.mouse.move(box.x + 100, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 180, box.y + 140);
    await page.mouse.up();
    expect(await board.getAttribute("viewBox")).not.toBe(before);
    await page.getByRole("button", { name: "Reset view", exact: true }).click();
    await expect(board).toHaveAttribute("viewBox", "0 0 1200 800");
    await board.focus();
    await page.keyboard.press("ArrowRight");
    await expect(board).toHaveAttribute("viewBox", "40 0 1200 800");
    await page.keyboard.press("Home");
    await page.setViewportSize({ width: 390, height: 844 });
    expect((await board.boundingBox())?.width).toBeLessThanOrEqual(390);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
  });
});
