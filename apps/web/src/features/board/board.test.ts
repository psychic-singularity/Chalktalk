import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  drawingCommandSchema,
  boardDocumentSchema,
  type BoardDocument,
} from "./schema";
import { emptyBoard, executeCommands, restoreDocument } from "./reducer";
import { createBoardStore } from "./store";
import {
  evaluateExpression,
  parseExpression,
  sampleFunction,
} from "./expression";
import { renderEquation, validateLatex } from "./equation";
import { BoardObjectView } from "./object-view";
import { INITIAL_VIEW, zoomAt } from "./viewport";

function fixture(name: string) {
  return JSON.parse(
    readFileSync(
      new URL(`../../../../../fixtures/board/${name}.json`, import.meta.url),
      "utf8",
    ),
  );
}
const snapshots = fixture("expected-snapshots") as Record<
  string,
  BoardDocument
>;
const rectangle = {
  type: "draw_rectangle",
  commandId: "create",
  id: "box",
  data: { kind: "rectangle", x: 20, y: 30, width: 200, height: 100 },
};
function apply(input: unknown, document = emptyBoard()) {
  const result = executeCommands(document, input);
  if (!result.ok) throw new Error(result.error);
  return result.document;
}

describe("command validation and cross-language fixtures", () => {
  for (const name of [
    "pythagoras",
    "binary-search",
    "neural-network",
    "lifecycle",
  ]) {
    it(`replays ${name} identically to the Python reference`, () => {
      const commands = fixture(name);
      commands.forEach((command: unknown) =>
        expect(drawingCommandSchema.safeParse(command).success).toBe(true),
      );
      const document = apply(commands);
      expect(document).toEqual(snapshots[name]);
      expect(restoreDocument(JSON.stringify(document))).toEqual(document);
    });
  }
  fixture("invalid-commands").forEach((command: unknown, i: number) => {
    it(`rejects invalid fixture ${i + 1} without throwing`, () => {
      expect(drawingCommandSchema.safeParse(command).success).toBe(false);
      expect(executeCommands(emptyBoard(), [command]).ok).toBe(false);
    });
  });
  it("rejects nonfinite values and mismatched discriminants", () => {
    expect(
      drawingCommandSchema.safeParse({
        ...rectangle,
        data: { ...rectangle.data, x: NaN },
      }).success,
    ).toBe(false);
    expect(
      drawingCommandSchema.safeParse({ ...rectangle, type: "draw_circle" })
        .success,
    ).toBe(false);
  });
  it("bounds batches and rejects unknown fields", () => {
    expect(executeCommands(emptyBoard(), []).ok).toBe(false);
    expect(executeCommands(emptyBoard(), Array(201).fill(rectangle)).ok).toBe(
      false,
    );
    expect(
      drawingCommandSchema.safeParse({ ...rectangle, script: "not allowed" })
        .success,
    ).toBe(false);
  });
});

describe("object lifecycle and atomic reducer", () => {
  it("generates unique IDs when omitted", () => {
    const input = [
      { ...rectangle, id: undefined },
      { ...rectangle, commandId: "another", id: undefined },
    ];
    const document = apply(input);
    expect(new Set(document.objects.map((o) => o.id)).size).toBe(2);
    expect(document.objects.every((o) => /^[0-9a-f-]{36}$/.test(o.id))).toBe(
      true,
    );
  });
  it("moves, highlights and updates one object while preserving identity", () => {
    const document = apply(fixture("lifecycle").slice(0, 4));
    expect(document.objects[0]).toMatchObject({
      id: "box",
      revision: 4,
      highlighted: true,
      data: { x: 100, y: 120 },
      style: { stroke: "red" },
    });
  });
  it("does not mutate the input document or input JSON", () => {
    const document = emptyBoard(),
      before = JSON.stringify(rectangle);
    apply([rectangle], document);
    expect(document).toEqual(emptyBoard());
    expect(JSON.stringify(rectangle)).toBe(before);
  });
  it("rejects nonexistent references, duplicate IDs, stale revisions and kind changes atomically", () => {
    const document = apply([rectangle]);
    const bad = [
      { type: "erase_object", commandId: "unknown", objectId: "missing" },
      { ...rectangle, commandId: "duplicate" },
      {
        type: "move_object",
        commandId: "stale",
        objectId: "box",
        expectedRevision: 2,
        x: 0,
        y: 0,
      },
      {
        type: "update_object",
        commandId: "kind",
        objectId: "box",
        data: { kind: "circle", x: 100, y: 100, radius: 20 },
      },
      {
        type: "move_object",
        commandId: "bounds",
        objectId: "box",
        x: 1190,
        y: 0,
      },
    ];
    for (const command of bad)
      expect(executeCommands(document, [command]).ok).toBe(false);
    const result = executeCommands(document, [
      {
        type: "highlight_object",
        commandId: "valid-first",
        objectId: "box",
        active: true,
      },
      bad[0],
    ]);
    expect(result.ok).toBe(false);
    expect(document.objects[0].highlighted).toBe(false);
  });
  it("deletes objects, preserves tombstones and rejects ID reuse", () => {
    const doc = apply(
      [{ type: "erase_object", commandId: "delete", objectId: "box" }],
      apply([rectangle]),
    );
    expect(doc.objects).toHaveLength(0);
    expect(doc.tombstones).toEqual(["box"]);
    expect(
      executeCommands(doc, [{ ...rectangle, commandId: "reuse" }]).ok,
    ).toBe(false);
  });
  it("clear respects student ownership; all-board clear is explicit", () => {
    const doc = apply(fixture("lifecycle"));
    expect(doc.objects.map((o) => o.id)).toEqual(["student-work"]);
    expect(
      executeCommands(doc, [
        {
          type: "erase_object",
          commandId: "no-erase",
          objectId: "student-work",
        },
      ]).ok,
    ).toBe(false);
    expect(
      apply([{ type: "clear_board", commandId: "all", scope: "all" }], doc)
        .objects,
    ).toEqual([]);
  });
  it("replaying the same command ID is idempotent; conflicting reuse fails", () => {
    const doc = apply([rectangle]);
    expect(apply([rectangle], doc)).toEqual(doc);
    expect(
      executeCommands(doc, [
        { ...rectangle, data: { ...rectangle.data, x: 50 } },
      ]).ok,
    ).toBe(false);
  });
  it("translates circles, lines and polygons by their top-left bounds", () => {
    const doc = apply([
      {
        type: "draw_circle",
        commandId: "c",
        id: "c",
        data: { kind: "circle", x: 100, y: 100, radius: 20 },
      },
      { type: "move_object", commandId: "mc", objectId: "c", x: 200, y: 200 },
      {
        type: "draw_polygon",
        commandId: "p",
        id: "p",
        data: {
          kind: "polygon",
          points: [
            { x: 0, y: 0 },
            { x: 20, y: 0 },
            { x: 20, y: 20 },
          ],
        },
      },
      { type: "move_object", commandId: "mp", objectId: "p", x: 300, y: 300 },
    ]);
    expect(doc.objects[0].data).toMatchObject({ x: 220, y: 220 });
    expect(doc.objects[1].data).toMatchObject({
      points: [
        { x: 300, y: 300 },
        { x: 320, y: 300 },
        { x: 320, y: 320 },
      ],
    });
  });
});

describe("Zustand state and serialization", () => {
  it("isolates stores and restores durable state without replay animations", () => {
    const one = createBoardStore(),
      two = createBoardStore();
    expect(one.getState().execute([rectangle]).ok).toBe(true);
    expect(two.getState().document.objects).toHaveLength(0);
    expect(one.getState().animations.box).toBe(700);
    expect(two.getState().restore(one.getState().serialize())).toBe(true);
    expect(two.getState().document).toEqual(one.getState().document);
    expect(two.getState().animations).toEqual({});
    expect(two.getState().execute([rectangle]).ok).toBe(true);
    expect(two.getState().document.revision).toBe(1);
  });
  it("keeps valid state after bad commands, snapshots and invalid versions", () => {
    const store = createBoardStore();
    store.getState().execute([rectangle]);
    const before = store.getState().serialize();
    expect(store.getState().execute([{}]).ok).toBe(false);
    for (const input of [
      "not JSON",
      "{}",
      JSON.stringify({ ...store.getState().document, protocolVersion: "2.0" }),
      " ".repeat(1048577),
    ]) {
      expect(store.getState().restore(input)).toBe(false);
      expect(store.getState().serialize()).toBe(before);
    }
  });
  it("rejects duplicate snapshot IDs and inconsistent revisions", () => {
    const doc = apply([rectangle]);
    expect(
      boardDocumentSchema.safeParse({ ...doc, tombstones: ["box"] }).success,
    ).toBe(false);
    expect(
      boardDocumentSchema.safeParse({
        ...doc,
        objects: [...doc.objects, doc.objects[0]],
      }).success,
    ).toBe(false);
    expect(
      boardDocumentSchema.safeParse({ ...doc, revision: 99 }).success,
    ).toBe(false);
  });
});

describe("restricted arithmetic, equations, rendering and viewport", () => {
  it.each([
    ["1+2*3", 0, 7],
    ["-x^2", 3, -9],
    ["2^3^2", 0, 512],
    ["sin(pi/2)", 0, 1],
    ["sqrt(9)+abs(-2)", 0, 5],
  ])("evaluates %s deterministically", (source, x, result) => {
    expect(
      evaluateExpression(parseExpression(source as string), x as number),
    ).toBeCloseTo(result as number);
  });
  it.each([
    "globalThis.alert(1)",
    "constructor(x)",
    "x=1",
    "x;1",
    "x[0]",
    "x**2",
    "2x",
    "sin(x,1)",
    "(".repeat(21) + "x" + ")".repeat(21),
    "x+".repeat(60) + "1",
  ])("rejects unsafe/unsupported arithmetic %s", (source) =>
    expect(() => parseExpression(source)).toThrow(),
  );
  it("samples bounded paths and splits discontinuities", () => {
    expect(evaluateExpression(parseExpression("1/(1/0)"), 0)).toBeNaN();
    const spec = {
      expression: "1/x",
      x: 0,
      y: 0,
      width: 500,
      height: 300,
      xMin: -2,
      xMax: 2,
      yMin: -5,
      yMax: 5,
    };
    const runs = sampleFunction(spec);
    expect(runs).toHaveLength(2);
    expect(
      runs
        .flat()
        .every(
          (p) =>
            Number.isFinite(p.x) &&
            Number.isFinite(p.y) &&
            p.y >= 0 &&
            p.y <= 300,
        ),
    ).toBe(true);
  });
  it("renders safe KaTeX and handles malformed syntax without injected error HTML", () => {
    expect(renderEquation("a^2 + b^2 = c^2").html).toContain("katex");
    expect(validateLatex("\\htmlClass{bad}{x}")).toBe(false);
    expect(renderEquation("\\frac")).toEqual({ error: true, html: "" });
  });
  it("renders each kind using SVG primitives, escaped text and progressive paths", () => {
    const doc = apply(fixture("pythagoras"));
    const markup = doc.objects
      .map((object) =>
        renderToStaticMarkup(
          createElement(BoardObjectView, { object, durationMs: 900 }),
        ),
      )
      .join("");
    expect(markup).toContain("polygon");
    expect(markup).toContain("foreignObject");
    expect(markup).toContain("katex");
    expect(markup).toContain('pathLength="1"');
    expect(markup).toContain("board-stroke");
    expect(markup).not.toContain("NaN");
    const text = apply([
      {
        type: "write_text",
        commandId: "text",
        data: {
          kind: "text",
          x: 0,
          y: 0,
          width: 500,
          height: 100,
          text: "<script>bad</script>",
          fontSize: 20,
        },
      },
    ]).objects[0];
    expect(
      renderToStaticMarkup(createElement(BoardObjectView, { object: text })),
    ).not.toContain("<script>");
  });
  it("keeps the zoom anchor fixed and clamps zoom", () => {
    expect(zoomAt(INITIAL_VIEW, 2)).toEqual({ zoom: 2, x: 300, y: 200 });
    expect(zoomAt(INITIAL_VIEW, 100).zoom).toBe(4);
    expect(zoomAt(INITIAL_VIEW, 0.001).zoom).toBe(0.5);
  });
});
