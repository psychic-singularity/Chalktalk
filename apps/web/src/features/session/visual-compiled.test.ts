import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { inspectLayout } from "../board/layout";
import { BoardObjectView } from "../board/object-view";
import { emptyBoard, executeCommands } from "../board/reducer";
import { boardDocumentSchema, drawingCommandSchema } from "../board/schema";
import { textHeight, wrapText } from "../board/text-layout";

const fixture: {
  cases: { id: string; stages: { commands: unknown[]; board: unknown }[] }[];
} = JSON.parse(
  readFileSync(
    resolve(process.cwd(), "../../fixtures/visual-compiled.json"),
    "utf8",
  ),
);

for (const example of fixture.cases) {
  it(`renders backend-compiled ${example.id} steps with stable IDs and valid layout`, () => {
    let board = emptyBoard();
    for (const stage of example.stages) {
      const expected = boardDocumentSchema.parse(stage.board);
      const applied = executeCommands(
        board,
        stage.commands.map((c) => drawingCommandSchema.parse(c)),
      );
      expect(applied.ok).toBe(true);
      if (!applied.ok)
        throw new Error("Compiled commands failed browser validation");
      board = boardDocumentSchema.parse({
        ...applied.document,
        layout: expected.layout,
      });
      expect(board.objects).toEqual(expected.objects);
      expect(inspectLayout(board).issues).toEqual([]);
      for (const object of board.objects) {
        const data = object.data;
        if (data.kind === "text") {
          expect(
            textHeight(data.text, data.width, data.fontSize),
          ).toBeLessThanOrEqual(data.height);
        }
      }
      const markup = board.objects
        .map((object) =>
          renderToStaticMarkup(
            createElement(BoardObjectView, { object, durationMs: 0 }),
          ),
        )
        .join("");
      expect(markup).toContain("data-object-id");
      expect(markup).not.toContain("NaN");
      expect(markup).not.toContain("<script");
      if (example.id === "geometry") expect(markup).toContain("katex");
    }
  });
}

for (const label of ["Start", "Visit", "Queue", "आरंभ", "A😀B"]) {
  it(`keeps the complete ${label} label visible in a compiled circle`, () => {
    expect(wrapText(label, 68, 20)).toEqual([label]);
    expect(textHeight(label, 68, 20)).toBeLessThanOrEqual(36);
  });
}
