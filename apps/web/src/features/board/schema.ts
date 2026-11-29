import { z } from "zod";
import { parseExpression } from "./expression";
import { validateLatex } from "./equation";
import { identifierSchema } from "./identifiers";
import { layoutMetadataSchema, layoutReferenceErrors } from "./layout-schema";
import { semanticMetadataSchema, semanticReferenceErrors } from "./semantics";
export { identifierSchema } from "./identifiers";

export const BOARD_WIDTH = 1200;
export const BOARD_HEIGHT = 800;
const finite = z.number().finite();
const x = finite.min(0).max(BOARD_WIDTH),
  y = finite.min(0).max(BOARD_HEIGHT);
const width = finite.positive().max(BOARD_WIDTH),
  height = finite.positive().max(BOARD_HEIGHT);
const fontSize = z.union([
  z.literal(20),
  z.literal(28),
  z.literal(36),
  z.literal(48),
]);
const point = z.strictObject({ x, y });
const color = z.enum(["ink", "blue", "red", "green", "purple", "amber"]);
export const styleSchema = z.strictObject({
  stroke: color,
  fill: z.enum(["none", "ink", "blue", "red", "green", "purple", "amber"]),
  strokeWidth: z.union([
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(6),
  ]),
});
export const DEFAULT_STYLE: z.infer<typeof styleSchema> = {
  stroke: "ink",
  fill: "none",
  strokeWidth: 3,
};

const rectangle = z.strictObject({
  kind: z.literal("rectangle"),
  x,
  y,
  width,
  height,
});
const circle = z.strictObject({
  kind: z.literal("circle"),
  x,
  y,
  radius: finite.positive().max(400),
});
const line = z.strictObject({
  kind: z.literal("line"),
  x1: x,
  y1: y,
  x2: x,
  y2: y,
});
const arrow = line.extend({ kind: z.literal("arrow") });
const polygon = z.strictObject({
  kind: z.literal("polygon"),
  points: z.array(point).min(3).max(64),
});
const text = z.strictObject({
  kind: z.literal("text"),
  x,
  y,
  width,
  height,
  text: z.string().min(1).max(500),
  fontSize,
});
const equation = z.strictObject({
  kind: z.literal("equation"),
  x,
  y,
  width,
  height,
  latex: z.string().min(1).max(1000),
  fontSize,
});
const func = z.strictObject({
  kind: z.literal("function"),
  x,
  y,
  width,
  height,
  expression: z.string().min(1).max(200),
  xMin: finite.min(-1000).max(1000),
  xMax: finite.min(-1000).max(1000),
  yMin: finite.min(-1000).max(1000),
  yMax: finite.min(-1000).max(1000),
});

const dataUnion = z.discriminatedUnion("kind", [
  rectangle,
  circle,
  line,
  arrow,
  polygon,
  text,
  equation,
  func,
]);
export type BoardData = z.infer<typeof dataUnion>;

export function dataBounds(data: BoardData) {
  if (data.kind === "circle")
    return {
      x: data.x - data.radius,
      y: data.y - data.radius,
      width: data.radius * 2,
      height: data.radius * 2,
    };
  if (data.kind === "line" || data.kind === "arrow")
    return {
      x: Math.min(data.x1, data.x2),
      y: Math.min(data.y1, data.y2),
      width: Math.abs(data.x2 - data.x1),
      height: Math.abs(data.y2 - data.y1),
    };
  if (data.kind === "polygon") {
    const xs = data.points.map((p) => p.x),
      ys = data.points.map((p) => p.y);
    return {
      x: Math.min(...xs),
      y: Math.min(...ys),
      width: Math.max(...xs) - Math.min(...xs),
      height: Math.max(...ys) - Math.min(...ys),
    };
  }
  return { x: data.x, y: data.y, width: data.width, height: data.height };
}

function checkData(data: BoardData, ctx: z.RefinementCtx) {
  const b = dataBounds(data);
  if (
    b.x < 0 ||
    b.y < 0 ||
    b.x + b.width > BOARD_WIDTH ||
    b.y + b.height > BOARD_HEIGHT
  )
    ctx.addIssue({
      code: "custom",
      message: "Object must fit within the 1200×800 board.",
    });
  if (data.kind === "equation" && !validateLatex(data.latex))
    ctx.addIssue({
      code: "custom",
      message: "Invalid or unsupported equation.",
    });
  if (data.kind === "function") {
    if (data.xMin >= data.xMax || data.yMin >= data.yMax)
      ctx.addIssue({
        code: "custom",
        message: "Plot ranges must be increasing.",
      });
    try {
      parseExpression(data.expression);
    } catch {
      ctx.addIssue({
        code: "custom",
        message: "Invalid restricted function expression.",
      });
    }
  }
}

export const boardDataSchema = dataUnion.superRefine(checkData);
const common = { commandId: identifierSchema };
const create = {
  ...common,
  id: identifierSchema.nullish(),
  style: styleSchema.nullish(),
  author: z.enum(["tutor", "student"]).nullish(),
  sourceTurnId: identifierSchema.nullish(),
  durationMs: finite.int().min(0).max(4000).nullish(),
  semantic: semanticMetadataSchema.nullish(),
};
const existing = {
  ...common,
  objectId: identifierSchema,
  expectedRevision: finite.int().min(1).nullish(),
};

/** Adding a command requires its schema, reducer handling, renderer (for a new kind), and tests. */
export const drawingCommandSchema = z.discriminatedUnion("type", [
  z.strictObject({
    ...create,
    type: z.literal("draw_rectangle"),
    data: rectangle.superRefine(checkData),
  }),
  z.strictObject({
    ...create,
    type: z.literal("draw_circle"),
    data: circle.superRefine(checkData),
  }),
  z.strictObject({
    ...create,
    type: z.literal("draw_line"),
    data: line.superRefine(checkData),
  }),
  z.strictObject({
    ...create,
    type: z.literal("draw_arrow"),
    data: arrow.superRefine(checkData),
  }),
  z.strictObject({
    ...create,
    type: z.literal("draw_polygon"),
    data: polygon.superRefine(checkData),
  }),
  z.strictObject({
    ...create,
    type: z.literal("write_text"),
    data: text.superRefine(checkData),
  }),
  z.strictObject({
    ...create,
    type: z.literal("write_equation"),
    data: equation.superRefine(checkData),
  }),
  z.strictObject({
    ...create,
    type: z.literal("plot_function"),
    data: func.superRefine(checkData),
  }),
  z.strictObject({
    ...existing,
    type: z.literal("highlight_object"),
    active: z.boolean(),
  }),
  z.strictObject({ ...existing, type: z.literal("move_object"), x, y }),
  z
    .strictObject({
      ...existing,
      type: z.literal("update_object"),
      data: boardDataSchema.nullish(),
      style: styleSchema.nullish(),
      semantic: semanticMetadataSchema.nullish(),
    })
    .refine(
      (c) => c.data != null || c.style != null || c.semantic !== undefined,
      "Update needs data, style or an explicit semantic value.",
    ),
  z.strictObject({ ...existing, type: z.literal("erase_object") }),
  z.strictObject({
    ...common,
    type: z.literal("clear_board"),
    scope: z.enum(["tutor", "all"]),
  }),
]);

export type DrawingCommand = z.infer<typeof drawingCommandSchema>;
export type CreateCommand = Extract<
  DrawingCommand,
  {
    type:
      | "draw_rectangle"
      | "draw_circle"
      | "draw_line"
      | "draw_arrow"
      | "draw_polygon"
      | "write_text"
      | "write_equation"
      | "plot_function";
  }
>;
export function isCreateCommand(
  command: DrawingCommand,
): command is CreateCommand {
  return [
    "draw_rectangle",
    "draw_circle",
    "draw_line",
    "draw_arrow",
    "draw_polygon",
    "write_text",
    "write_equation",
    "plot_function",
  ].includes(command.type);
}
export const commandBatchSchema = z.array(drawingCommandSchema).min(1).max(200);
export const boardObjectSchema = z.strictObject({
  id: identifierSchema,
  author: z.enum(["tutor", "student"]),
  sourceTurnId: identifierSchema.nullable(),
  revision: finite.int().min(1),
  highlighted: z.boolean(),
  style: styleSchema,
  data: boardDataSchema,
  semantic: semanticMetadataSchema.nullish(),
});
export type BoardObject = z.infer<typeof boardObjectSchema>;

export const boardDocumentSchema = z
  .strictObject({
    protocolVersion: z.literal("1.0"),
    revision: finite.int().min(0),
    objects: z.array(boardObjectSchema).max(200),
    tombstones: z.array(identifierSchema).max(1000),
    appliedCommands: z.array(drawingCommandSchema).max(2000),
    layout: layoutMetadataSchema.nullish(),
  })
  .superRefine((doc, ctx) => {
    for (const message of semanticReferenceErrors(doc.objects))
      ctx.addIssue({ code: "custom", path: ["objects"], message });
    if (doc.layout)
      for (const message of layoutReferenceErrors(doc.layout, doc.objects))
        ctx.addIssue({ code: "custom", path: ["layout"], message });
    const ids = [...doc.objects.map((o) => o.id), ...doc.tombstones];
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({
        code: "custom",
        message: "Object/tombstone IDs must be unique and disjoint.",
      });
    if (
      new Set(doc.appliedCommands.map((c) => c.commandId)).size !==
      doc.appliedCommands.length
    )
      ctx.addIssue({ code: "custom", message: "Command IDs must be unique." });
    if (
      doc.revision !== doc.appliedCommands.length ||
      doc.objects.some((o) => o.revision > doc.revision)
    )
      ctx.addIssue({
        code: "custom",
        message: "Snapshot revisions are inconsistent.",
      });
    if (new TextEncoder().encode(JSON.stringify(doc)).length > 1_048_576)
      ctx.addIssue({ code: "custom", message: "Snapshot exceeds 1 MiB." });
  });
export type BoardDocument = z.infer<typeof boardDocumentSchema>;
