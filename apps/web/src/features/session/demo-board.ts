/** Offline fixture authoring through the established deterministic layout helpers. */
import { emptyBoard, executeCommands } from "../board/reducer";
import {
  layoutHorizontal,
  connectObjects,
  inspectLayout,
} from "../board/layout";
import type { DrawingCommand } from "../board/schema";

export function demoTreeCommands(): DrawingCommand[] {
  let board = emptyBoard();
  for (const id of ["root", "left", "right", "right_left", "right_right"]) {
    const result = executeCommands(board, [
      {
        type: "draw_circle",
        commandId: `${id}-create`,
        id,
        data: { kind: "circle", x: 100, y: 100, radius: 45 },
        semantic: { label: id.replaceAll("_", " "), role: "tree_node" },
      },
    ]);
    if (!result.ok) throw new Error(result.error);
    board = result.document;
  }
  for (const [ids, x, y, gap, prefix] of [
    [["root"], 504, 40, 0, "root-row"],
    [["left", "right"], 204, 240, 507, "middle-row"],
    [["right_left", "right_right"], 654, 460, 207, "leaf-row"],
  ] as const)
    board = layoutHorizontal(board, [...ids], {
      x,
      y,
      gap,
      commandPrefix: prefix,
    }).document;
  for (const [from, to] of [
    ["root", "left"],
    ["root", "right"],
    ["right", "right_left"],
    ["right", "right_right"],
  ]) {
    board = connectObjects(board, from, to, {
      id: `edge-${from}-${to}`,
    }).document;
  }
  if (inspectLayout(board).issues.length)
    throw new Error("Invalid demo layout");
  const operations: DrawingCommand[] = board.objects.map(
    (o) =>
      ({
        type: o.data.kind === "circle" ? "draw_circle" : "draw_arrow",
        commandId: o.id,
        id: o.id,
        data: o.data,
        semantic: o.semantic ?? {
          label: o.id,
          role: "tree_edge",
          relationships: board
            .layout!.connectors.filter((c) => c.objectId === o.id)
            .flatMap((c) => [
              { type: "connects_to" as const, targetId: c.fromId },
              { type: "connects_to" as const, targetId: c.toId },
            ]),
        },
      }) as DrawingCommand,
  );
  for (const [id, children] of [
    ["root", ["left", "right"]],
    ["right", ["right_left", "right_right"]],
  ] as const)
    operations.push({
      type: "update_object",
      commandId: `${id}-link`,
      objectId: id,
      semantic: {
        label: id,
        role: "tree_node",
        relationships: children.map((targetId) => ({
          type: "parent_of",
          targetId,
        })),
      },
    });
  return operations;
}
