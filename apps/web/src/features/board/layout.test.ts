import { describe, expect, it } from "vitest";
import shared from "../../../../../fixtures/board/layout-metadata.json";
import {
  boardDocumentSchema,
  type BoardDocument,
  type DrawingCommand,
} from "./schema";
import { emptyBoard, executeCommands } from "./reducer";
import { createBoardStore } from "./store";
import {
  addGroup,
  alignItems,
  connectObjects,
  fitToCanvas,
  groupBounds,
  inspectLayout,
  labelInside,
  layoutHorizontal,
  layoutVertical,
} from "./layout";
import { emptyLayout } from "./layout-schema";
import { containsLabel, objectBounds, objectsOverlap } from "./layout-geometry";
import { createLayoutExamples, exampleDocument } from "./layout-examples";

function draw(commands: unknown[], document = emptyBoard()): BoardDocument {
  const result = executeCommands(document, commands);
  if (!result.ok) throw new Error(result.error);
  return result.document;
}
const rect = (
  id: string,
  x: number,
  y: number,
  width = 120,
  height = 80,
): DrawingCommand => ({
  type: "draw_rectangle",
  commandId: `${id}-draw`,
  id,
  data: { kind: "rectangle", x, y, width, height },
});
const text = (id: string, x: number, y: number): DrawingCommand => ({
  type: "write_text",
  commandId: `${id}-write`,
  id,
  data: {
    kind: "text",
    x,
    y,
    width: 80,
    height: 32,
    text: "Label",
    fontSize: 20,
  },
});

describe("layout gallery", () => {
  for (const key of [
    "layoutFlowchart",
    "layoutTree",
    "layoutArray",
    "layoutGeometry",
    "layoutNetwork",
  ] as const) {
    it(`${key} stays on canvas with no unintended overlap`, () => {
      const example = createLayoutExamples()[key],
        doc = exampleDocument(example),
        report = inspectLayout(doc, 24);
      expect(report.issues).toEqual([]);
      expect(report.intentional.length).toBeGreaterThan(0);
      expect(doc.objects.length).toBeGreaterThan(5);
      const store = createBoardStore();
      expect(store.getState().restore(JSON.stringify(doc))).toBe(true);
      expect(JSON.parse(store.getState().serialize())).toEqual(doc);
    });
  }
  it("neural connections and tree edges preserve explicit topology", () => {
    const examples = createLayoutExamples();
    expect(
      exampleDocument(examples.layoutTree).layout?.connectors,
    ).toHaveLength(6);
    expect(
      exampleDocument(examples.layoutNetwork).layout?.connectors,
    ).toHaveLength(9);
  });
});

describe("bounds and intentional overlap", () => {
  it("measures stroke and arrowhead extents instead of zero-width line boxes", () => {
    const doc = draw([
      {
        type: "draw_arrow",
        commandId: "arrow",
        id: "arrow",
        data: { kind: "arrow", x1: 100, y1: 300, x2: 100, y2: 100 },
      },
    ]);
    const b = objectBounds(doc.objects[0]);
    expect(b.width).toBeCloseTo(19);
    expect(b.height).toBeCloseTo(203);
  });
  it("detects text/equation collisions; grouping alone never suppresses them", () => {
    const doc = draw([rect("box", 100, 100), text("label", 120, 120)]);
    expect(inspectLayout(doc).issues).toHaveLength(1);
    const grouped = addGroup(doc, "node-group", ["box", "label"]);
    expect(inspectLayout(grouped).issues[0].code).toBe("overlap");
    grouped.layout!.labels.push({ labelId: "label", containerId: "box" });
    expect(inspectLayout(grouped).issues).toEqual([]);
    expect(inspectLayout(grouped).intentional).toHaveLength(1);
    const equation = draw(
      [
        {
          type: "write_equation",
          commandId: "eq",
          id: "eq",
          data: {
            kind: "equation",
            x: 110,
            y: 110,
            width: 90,
            height: 40,
            latex: "x^2",
            fontSize: 20,
          },
        },
      ],
      doc,
    );
    expect(
      inspectLayout(equation).issues.some((i) => i.objectIds.includes("eq")),
    ).toBe(true);
  });
  it("requires actual containment; stale label intent becomes an error after a move", () => {
    const doc = labelInside(draw([rect("box", 100, 100)]), "box", {
      id: "label",
      text: "Value",
    }).document;
    const moved = draw(
      [
        {
          type: "move_object",
          commandId: "escape",
          objectId: "label",
          x: 500,
          y: 500,
        },
      ],
      doc,
    );
    expect(
      inspectLayout(moved).issues.some(
        (i) => i.code === "label_outside_container",
      ),
    ).toBe(true);
  });
  it("does not flag the empty corner of a triangle's bounding box", () => {
    const doc = draw([
      {
        type: "draw_polygon",
        commandId: "triangle",
        id: "triangle",
        data: {
          kind: "polygon",
          points: [
            { x: 100, y: 100 },
            { x: 100, y: 400 },
            { x: 400, y: 400 },
          ],
        },
      },
      text("outside", 300, 120),
    ]);
    expect(objectsOverlap(doc.objects[0], doc.objects[1])).toBe(false);
  });
  it("catches diagonal wire crossings of labels but ignores wire-to-wire crossings", () => {
    const doc = draw([
      {
        type: "draw_line",
        commandId: "wire",
        id: "wire",
        data: { kind: "line", x1: 50, y1: 50, x2: 450, y2: 450 },
      },
      text("label", 200, 200),
      {
        type: "draw_line",
        commandId: "other",
        id: "other",
        data: { kind: "line", x1: 50, y1: 450, x2: 450, y2: 50 },
      },
    ]);
    expect(objectsOverlap(doc.objects[0], doc.objects[1])).toBe(true);
    expect(objectsOverlap(doc.objects[0], doc.objects[2])).toBe(false);
  });
  it("reports painted overflow and requires explicit reasons for annotation overlap", () => {
    const doc = draw([rect("edge", 0, 0), rect("annotation", 20, 20, 40, 40)]);
    doc.layout = {
      ...emptyLayout(),
      allowedOverlaps: [
        { a: "edge", b: "annotation", reason: "Geometric annotation" },
      ],
    };
    expect(inspectLayout(doc).issues.map((i) => i.code)).toEqual([
      "outside_canvas",
    ]);
    expect(inspectLayout(doc).intentional).toHaveLength(1);
  });
});

describe("alignment, spacing, compound groups and fit", () => {
  it("uses exact painted spacing and cross-axis alignment", () => {
    const doc = draw([rect("a", 80, 100), rect("b", 300, 150, 180, 120)]);
    const horizontal = layoutHorizontal(doc, ["a", "b"], {
      x: 100,
      y: 160,
      gap: 36,
      commandPrefix: "row",
    });
    const [a, b] = horizontal.document.objects.map(objectBounds);
    expect(b.x - a.x - a.width).toBeCloseTo(36);
    expect(a.y + a.height / 2).toBeCloseTo(b.y + b.height / 2);
    expect(doc.objects[0].data).toMatchObject({ x: 80, y: 100 });
    const vertical = layoutVertical(doc, ["a", "b"], {
      x: 100,
      y: 160,
      gap: 24,
      align: "end",
      commandPrefix: "column",
    });
    const [c, d] = vertical.document.objects.map(objectBounds);
    expect(d.y - c.y - c.height).toBeCloseTo(24);
    expect(c.x + c.width).toBeCloseTo(d.x + d.width);
    expect(horizontal.commands.every((c) => c.type === "move_object")).toBe(
      true,
    );
  });
  it("moves groups without changing member offsets or identity", () => {
    let doc = labelInside(draw([rect("box", 100, 100)]), "box", {
      id: "label",
      text: "Node",
    }).document;
    doc = addGroup(doc, "node", ["box", "label"]);
    const before = doc.objects.map(objectBounds);
    const result = layoutHorizontal(doc, ["node"], {
      x: 500,
      y: 300,
      commandPrefix: "group",
    });
    const after = result.document.objects.map(objectBounds);
    expect(after[1].x - after[0].x).toBeCloseTo(before[1].x - before[0].x);
    expect(after[1].y - after[0].y).toBeCloseTo(before[1].y - before[0].y);
    expect(result.report.issues).toEqual([]);
    expect(groupBounds(result.document, "node").x).toBeCloseTo(500);
  });
  it("aligns independently and translates into a safe margin", () => {
    const doc = draw([rect("a", 0, 0), rect("b", 300, 300)]);
    const fitted = fitToCanvas(doc, undefined, 24, "fit");
    expect(fitted.report.issues).toEqual([]);
    const aligned = alignItems(fitted.document, ["a", "b"], "left", {
      coordinate: 100,
      commandPrefix: "align",
    });
    expect(aligned.document.objects.map((o) => objectBounds(o).x)).toEqual([
      100, 100,
    ]);
  });
  it("rejects impossible layouts, repeated members and bad spacing without mutation", () => {
    const doc = draw([rect("a", 100, 100, 1100, 100)]),
      before = JSON.stringify(doc);
    expect(() => layoutHorizontal(doc, ["a"], { x: 1000, y: 100 })).toThrow();
    expect(() =>
      layoutVertical(doc, ["a"], { x: 50, y: 100, gap: -1 }),
    ).toThrow();
    expect(() => layoutVertical(doc, ["a"], { x: NaN, y: 100 })).toThrow();
    expect(() =>
      layoutHorizontal(doc, ["a", "a"], { x: 24, y: 100 }),
    ).toThrow();
    expect(() =>
      fitToCanvas(draw([rect("huge", 0, 100, 1190, 100)])),
    ).toThrow();
    expect(JSON.stringify(doc)).toBe(before);
  });
});

describe("labeled connectors and metadata lifecycle", () => {
  it("replays the shared metadata lifecycle without changing old commands", () => {
    const doc = boardDocumentSchema.parse({
      ...draw(shared.commands),
      layout: shared.layout,
    });
    const deleted = draw(
      [{ type: "erase_object", commandId: "erase", objectId: "box" }],
      doc,
    );
    expect(deleted.layout).toEqual(shared.afterErase);
    expect(deleted.objects.map((o) => o.id)).toEqual([
      "label",
      "circle",
      "link",
    ]);
  });
  it.each(shared.invalidLayouts)(
    "rejects shared invalid metadata %j",
    (layout) => {
      expect(
        boardDocumentSchema.safeParse({ ...draw(shared.commands), layout })
          .success,
      ).toBe(false);
    },
  );
  it("places a labeled boundary-to-boundary arrow and keeps it attached after arranging", () => {
    const doc = draw([rect("from", 100, 200), rect("to", 700, 200)]);
    const connected = connectObjects(doc, "from", "to", {
      id: "edge",
      label: { id: "edge-label", text: "next" },
    });
    expect(connected.report.issues).toEqual([]);
    expect(connected.connector.labelId).toBe("edge-label");
    const label = connected.document.objects.find(
      (o) => o.id === "edge-label",
    )!;
    expect(
      objectsOverlap(
        label,
        connected.document.objects.find((o) => o.id === "edge")!,
      ),
    ).toBe(false);
    const arranged = layoutVertical(connected.document, ["from", "to"], {
      x: 400,
      y: 160,
      gap: 160,
      commandPrefix: "connected",
    });
    expect(arranged.report.issues).toEqual([]);
    expect(
      arranged.commands.some(
        (c) => c.type === "update_object" && c.objectId === "edge",
      ),
    ).toBe(true);
    expect(
      arranged.document.objects.find((o) => o.id === "edge")?.data,
    ).not.toEqual(
      connected.document.objects.find((o) => o.id === "edge")?.data,
    );
  });
  it("rejects blocked connections and oversized labels instead of clipping or hiding a collision", () => {
    const doc = draw([
      rect("from", 100, 200),
      rect("to", 700, 200),
      rect("obstacle", 400, 180, 100, 120),
    ]);
    expect(() => connectObjects(doc, "from", "to", { id: "blocked" })).toThrow(
      /crosses/,
    );
    expect(() =>
      labelInside(doc, "from", { id: "large", text: "too large", width: 500 }),
    ).toThrow();
  });
  it("validates and serializes metadata; deletion prunes references without deleting other objects", () => {
    const store = createBoardStore();
    store.getState().execute([rect("box", 100, 100), text("label", 120, 120)]);
    const layout = {
      ...emptyLayout(),
      groups: [{ id: "node", objectIds: ["box", "label"] }],
      labels: [{ labelId: "label", containerId: "box" }],
    };
    expect(store.getState().setLayout(layout)).toBe(true);
    expect(
      store.getState().setLayout({
        ...layout,
        groups: [{ id: "bad", objectIds: ["missing"] }],
      }),
    ).toBe(false);
    expect(
      store
        .getState()
        .execute([
          { type: "erase_object", commandId: "erase", objectId: "box" },
        ]).ok,
    ).toBe(true);
    expect(store.getState().document.layout?.labels).toEqual([]);
    expect(store.getState().document.layout?.groups[0].objectIds).toEqual([
      "label",
    ]);
    expect(store.getState().restore(store.getState().serialize())).toBe(true);
    expect(
      boardDocumentSchema.safeParse({
        ...store.getState().document,
        layout: {
          ...emptyLayout(),
          groups: [{ id: "x", objectIds: ["label", "label"] }],
        },
      }).success,
    ).toBe(false);
  });
  it("distinguishes circle containment from its rectangular bounds", () => {
    const doc = draw([
      {
        type: "draw_circle",
        commandId: "c",
        id: "circle",
        data: { kind: "circle", x: 200, y: 200, radius: 100 },
      },
      text("outside", 110, 110),
    ]);
    expect(containsLabel(doc.objects[0], doc.objects[1])).toBe(false);
  });
  it("does not allow a label to bridge a concave notch even when its corners fit", () => {
    const doc = draw([
      {
        type: "draw_polygon",
        commandId: "notch",
        id: "notch",
        data: {
          kind: "polygon",
          points: [
            { x: 100, y: 100 },
            { x: 200, y: 100 },
            { x: 200, y: 250 },
            { x: 220, y: 250 },
            { x: 220, y: 100 },
            { x: 400, y: 100 },
            { x: 400, y: 400 },
            { x: 100, y: 400 },
          ],
        },
      },
      {
        type: "write_text",
        commandId: "bridge",
        id: "bridge",
        data: {
          kind: "text",
          x: 150,
          y: 200,
          width: 150,
          height: 32,
          text: "Bridging",
          fontSize: 20,
        },
      },
    ]);
    expect(containsLabel(doc.objects[0], doc.objects[1])).toBe(false);
  });
});
