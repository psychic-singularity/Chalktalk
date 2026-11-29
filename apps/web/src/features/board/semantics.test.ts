import { describe, expect, it } from "vitest";
import shared from "../../../../../fixtures/board/semantics.json";
import { boardDocumentSchema, type BoardDocument } from "./schema";
import { emptyBoard, executeCommands } from "./reducer";
import { createBoardStore } from "./store";
import { semanticMetadataSchema } from "./semantics";

function apply(commands: unknown[], doc = emptyBoard()): BoardDocument {
  const result = executeCommands(doc, commands);
  if (!result.ok) throw new Error(result.error);
  return result.document;
}

it("preserves the shared semantic fixture, Unicode labels and ordered equation IDs", () => {
  const doc = apply(shared.commands);
  expect(
    Object.fromEntries(doc.objects.map((o) => [o.id, o.semantic])),
  ).toEqual(shared.expectedMetadata);
  expect(
    doc.objects.filter((o) => o.semantic?.role === "equation").map((o) => o.id),
  ).toEqual(["eq1", "eq2"]);
  expect(apply(shared.commands, doc)).toEqual(doc);
});

it.each(shared.invalidMetadata)(
  "rejects invalid semantic metadata %j",
  (input) => {
    expect(semanticMetadataSchema.safeParse(input).success).toBe(false);
  },
);

describe("semantic state lifecycle", () => {
  it("round-trips through the existing Zustand snapshot without a new store", () => {
    const first = createBoardStore(),
      second = createBoardStore();
    expect(first.getState().execute(shared.commands).ok).toBe(true);
    expect(second.getState().restore(first.getState().serialize())).toBe(true);
    expect(second.getState().document).toEqual(first.getState().document);
  });
  it("preserves meaning through geometry/style changes and supports explicit metadata removal", () => {
    const doc = apply(shared.commands),
      before = doc.objects.find((o) => o.id === "root")!;
    const moved = apply(
      [
        {
          type: "move_object",
          commandId: "move",
          objectId: "root",
          x: 500,
          y: 100,
        },
        {
          type: "update_object",
          commandId: "style",
          objectId: "root",
          style: { stroke: "blue", fill: "none", strokeWidth: 3 },
        },
      ],
      doc,
    );
    expect(moved.objects.find((o) => o.id === "root")?.semantic).toEqual(
      before.semantic,
    );
    const cleared = apply(
      [
        {
          type: "update_object",
          commandId: "clear-meaning",
          objectId: "root",
          semantic: null,
        },
      ],
      moved,
    );
    const after = cleared.objects.find((o) => o.id === "root")!;
    expect(after.semantic).toBeNull();
    expect(after.data).toEqual(
      moved.objects.find((o) => o.id === "root")?.data,
    );
    expect(after.sourceTurnId).toBe(before.sourceTurnId);
  });
  it("prunes deleted references and advances the affected survivor revision once", () => {
    const doc = apply(shared.commands);
    const erased = apply(
      [{ type: "erase_object", commandId: "erase", objectId: "right" }],
      doc,
    );
    expect(erased.objects.find((o) => o.id === "root")).toMatchObject({
      revision: 3,
      semantic: { relationships: [{ type: "parent_of", targetId: "left" }] },
    });
    expect(erased.objects.find((o) => o.id === "leaf")).toMatchObject({
      revision: 2,
      semantic: { relationships: [] },
    });
    expect(erased.tombstones).toContain("right");
    expect(
      apply(
        [{ type: "erase_object", commandId: "erase", objectId: "right" }],
        erased,
      ),
    ).toEqual(erased);
  });
  it("rejects dangling/self references atomically instead of silently discarding them", () => {
    const doc = apply(shared.commands),
      snapshot = JSON.stringify(doc);
    for (const targetId of ["missing", "root"]) {
      const result = executeCommands(doc, [
        {
          type: "move_object",
          commandId: "move-first",
          objectId: "root",
          x: 200,
          y: 200,
        },
        {
          type: "update_object",
          commandId: "bad",
          objectId: "root",
          semantic: {
            label: "Root",
            role: "node",
            relationships: [{ type: "parent_of", targetId }],
          },
        },
      ]);
      expect(result.ok).toBe(false);
      expect(JSON.stringify(doc)).toBe(snapshot);
    }
  });
  it("keeps old snapshots valid and rejects invalid semantic snapshots", () => {
    const legacy = apply([
      {
        type: "draw_circle",
        commandId: "old",
        id: "old",
        data: { kind: "circle", x: 100, y: 100, radius: 20 },
      },
    ]);
    expect(Object.hasOwn(legacy.objects[0], "semantic")).toBe(false);
    expect(
      boardDocumentSchema.parse(JSON.parse(JSON.stringify(legacy))),
    ).toEqual(legacy);
    const invalid = {
      ...legacy,
      objects: [
        {
          ...legacy.objects[0],
          semantic: {
            label: "Old",
            role: "node",
            relationships: [{ type: "parent_of", targetId: "missing" }],
          },
        },
      ],
    };
    expect(boardDocumentSchema.safeParse(invalid).success).toBe(false);
  });
  it("clear prunes surviving student references without erasing student geometry", () => {
    const doc = apply(
      [
        {
          type: "draw_circle",
          commandId: "student",
          id: "student",
          author: "student",
          data: { kind: "circle", x: 100, y: 100, radius: 20 },
          semantic: {
            label: "Student note",
            role: "annotation",
            relationships: [{ type: "explains", targetId: "root" }],
          },
        },
      ],
      apply(shared.commands),
    );
    const cleared = apply(
      [{ type: "clear_board", commandId: "clear", scope: "tutor" }],
      doc,
    );
    expect(cleared.objects).toHaveLength(1);
    expect(cleared.objects[0]).toMatchObject({
      id: "student",
      revision: 2,
      semantic: { relationships: [] },
    });
    expect(cleared.objects[0].data).toEqual(doc.objects.at(-1)?.data);
  });
});
