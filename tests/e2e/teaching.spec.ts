import { expect, test } from "@playwright/test";

for (const [question, topic, stages, kind] of [
  ["Explain binary search in Hinglish", "Binary search", 3, "rectangle"],
  [
    "Explain Pythagorean theorem step by step",
    "Pythagorean theorem",
    3,
    "polygon",
  ],
  ["Explain TCP congestion control", "TCP congestion control", 2, "function"],
  [
    "Explain gradient descent using a visual analogy",
    "Gradient descent",
    2,
    "function",
  ],
] as const) {
  test(`M2.1 ${topic} uses progressive actions in the existing renderer`, async ({
    page,
  }) => {
    await page.goto("/");
    await page
      .getByRole("checkbox", {
        name: "Speak new lessons automatically when the first segment is ready",
      })
      .uncheck();
    await page
      .getByRole("button", { name: "Start session", exact: true })
      .click();
    const input = page.getByRole("textbox", {
      name: "Question or check answer",
    });
    const ask = page.getByRole("button", { name: "Ask", exact: true });
    const next = page.getByRole("button", {
      name: "Show next segment",
      exact: true,
    });
    await input.fill(question);
    await ask.click();
    await expect(next).toBeEnabled();
    await expect(page.locator("[data-object-id]")).toHaveCount(0);
    await next.click();
    await expect(page.getByLabel("Current lesson")).toContainText(topic);
    await expect(
      page.locator(`[data-object-kind="${kind}"]`).first(),
    ).toBeVisible();
    const ids = await page
      .locator("[data-object-id]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-object-id")),
      );
    for (let index = 1; index < stages; index++) {
      await expect(next).toBeEnabled();
      await next.click();
    }
    await expect(next).toHaveCount(0);
    const finalIds = await page
      .locator("[data-object-id]")
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute("data-object-id")),
      );
    expect(ids.every((id) => finalIds.includes(id))).toBe(true);
    await expect(
      page.getByRole("button", { name: "Answer this check" }).last(),
    ).toBeVisible();
    if (topic === "Pythagorean theorem")
      await expect(page.locator('[data-object-kind="equation"]')).toHaveCount(
        2,
      );
    else expect(finalIds).toEqual(ids);
    if (topic === "TCP congestion control") {
      const curve = page.locator('[data-object-kind="function"]');
      await expect(curve).toHaveAttribute("data-object-revision", "2");
      await page
        .getByRole("button", { name: "Ask a separate question" })
        .click();
      await input.fill("Highlight the curve showing congestion window");
      await ask.click();
      await expect(next).toBeEnabled();
      await next.click();
      await expect(curve.locator('[data-highlight="true"]')).toBeVisible();
    }
    if (topic === "Binary search") {
      await page
        .getByRole("button", { name: "Ask a separate question" })
        .click();
      await input.fill("Why is sorted order important here?");
      await ask.click();
      await expect(next).toBeEnabled();
      await next.click();
      await expect(next).toHaveCount(0);
      await expect(page.getByLabel("Delivered conversation")).toContainText(
        "Sorted order",
      );
      await expect(page.locator("[data-object-id]")).toHaveCount(ids.length);
    }
  });
}

test("keyless incremental teaching, references and revisable misconception evidence", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("checkbox", {
      name: "Speak new lessons automatically when the first segment is ready",
    })
    .uncheck();
  await page
    .getByRole("button", { name: "Start session", exact: true })
    .click();
  await expect(
    page.getByText("Demo · scripted text teaching", { exact: false }),
  ).toBeVisible();
  const input = page.getByRole("textbox", { name: "Question or check answer" });
  const ask = page.getByRole("button", { name: "Ask", exact: true });
  const next = page.getByRole("button", {
    name: "Show next segment",
    exact: true,
  });
  await ask.click();
  await expect(next).toBeEnabled();
  await expect(page.locator("[data-object-id]")).toHaveCount(0);
  await next.click();
  await expect(page.locator("[data-object-id]")).toHaveCount(9);
  await expect(next).toBeEnabled();
  await next.click();
  await expect(next).toHaveCount(0);
  await page.getByRole("button", { name: "Ask a separate question" }).click();
  await input.fill("Remove the right subtree");
  await ask.click();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page.locator("[data-object-id]")).toHaveCount(3);
  await expect(next).toHaveCount(0);
  await input.fill("A binary tree always has exactly two children");
  await ask.click();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page.getByLabel("Learning evidence")).toContainText("suspected");
  await expect(next).toHaveCount(0);
  await input.fill(
    "A binary tree has at most two children, so zero or one is allowed",
  );
  const answered = page.waitForRequest(
    (request) =>
      request.url().endsWith("/lesson-turns") && request.method() === "POST",
  );
  await ask.click();
  const answerBody = (await answered).postDataJSON();
  expect(answerBody.intent).toBe("answer");
  expect(answerBody.responseToMessageId).toBeTruthy();
  await expect(next).toBeEnabled();
  await next.click();
  await expect(page.getByLabel("Learning evidence")).toContainText("dismissed");
  await expect(page.getByLabel("Learning evidence")).toContainText(
    "2 student evidence",
  );
});
