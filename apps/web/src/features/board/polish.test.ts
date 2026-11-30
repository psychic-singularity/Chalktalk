import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { emptyBoard, executeCommands } from "./reducer";
import { BoardObjectView } from "./object-view";
import { fitViewport, INITIAL_VIEW } from "./viewport";
import { parseArrayLabel } from "./text-layout";

it("fits only the camera, with padding and a readable maximum zoom", () => {
  expect(fitViewport(null)).toEqual(INITIAL_VIEW);
  const bounds = { x: 400, y: 200, width: 300, height: 200 };
  const before = { ...bounds };
  const view = fitViewport(bounds);
  expect(view.zoom).toBe(2);
  expect(view.x).toBeLessThan(bounds.x);
  expect(view.y).toBeLessThan(bounds.y);
  expect(view.x + 1200 / view.zoom).toBeGreaterThan(bounds.x + bounds.width);
  expect(bounds).toEqual(before);
});

it("classifies only bounded array index/value/pointer labels", () => {
  expect(parseArrayLabel("2: 8 [MID]")).toEqual({
    index: "2",
    value: "8",
    pointers: "MID",
  });
  expect(parseArrayLabel("0: 12")).toEqual({
    index: "0",
    value: "12",
    pointers: "",
  });
  expect(parseArrayLabel("Explain BFS")).toBeNull();
  expect(parseArrayLabel("0: this value is much too long")).toBeNull();
});

it("centers node labels and safely separates array pointers and indices without mutating objects", () => {
  const result = executeCommands(emptyBoard(), [
    {
      type: "draw_rectangle",
      commandId: "shape",
      id: "cell",
      data: { kind: "rectangle", x: 100, y: 100, width: 180, height: 96 },
      semantic: { label: "cell", role: "array_cell" },
    },
    {
      type: "write_text",
      commandId: "label",
      id: "caption",
      data: {
        kind: "text",
        x: 112,
        y: 116,
        width: 156,
        height: 64,
        text: "2: 8 [MID]",
        fontSize: 20,
      },
      semantic: {
        label: "caption",
        role: "node_label",
        relationships: [{ type: "labels", targetId: "cell" }],
      },
    },
  ]);
  if (!result.ok) throw new Error("Invalid test commands");
  const document = result.document;
  const before = structuredClone(document);
  const markup = renderToStaticMarkup(
    createElement(BoardObjectView, {
      object: document.objects[1],
      container: document.objects[0],
    }),
  );
  expect(markup).toContain('text-anchor="middle"');
  expect(markup).toContain("index 2");
  expect(markup).toContain("MID");
  expect(document).toEqual(before);
  const generic = renderToStaticMarkup(
    createElement(BoardObjectView, { object: document.objects[1] }),
  );
  expect(generic).toContain("2: 8 [MID]");
});
