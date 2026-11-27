import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  boardDocumentSchema,
  boardObjectSchema,
  dataBounds,
  identifierSchema,
  type BoardDocument,
  type BoardObject,
  type DrawingCommand,
} from "./schema";
import {
  emptyLayout,
  layoutReferenceErrors,
  type LayoutConnector,
  type LayoutMetadata,
  type PortSide,
} from "./layout-schema";
import {
  boundaryPort,
  center,
  containsLabel,
  edgePenetrates,
  isEdge,
  objectBounds,
  objectsOverlap,
  unionBounds,
  type Bounds,
  type Point,
} from "./layout-geometry";
import { executeCommands } from "./reducer";
import { estimatedTextWidth, textHeight } from "./text-layout";

export type LayoutIssue = {
  code:
    | "overlap"
    | "outside_canvas"
    | "label_outside_container"
    | "invalid_metadata";
  objectIds: string[];
  message: string;
};
export type LayoutReport = {
  issues: LayoutIssue[];
  intentional: { objectIds: string[]; reason: string }[];
  bounds: Bounds | null;
};

export function insideCanvas(b: Bounds, padding = 0): boolean {
  return (
    b.x >= padding - 1e-7 &&
    b.y >= padding - 1e-7 &&
    b.x + b.width <= BOARD_WIDTH - padding + 1e-7 &&
    b.y + b.height <= BOARD_HEIGHT - padding + 1e-7
  );
}

/** Reports placement problems; existing drawing commands are never silently rewritten/rejected. */
export function inspectLayout(
  document: BoardDocument,
  padding = 0,
): LayoutReport {
  const layout = document.layout ?? emptyLayout(),
    objects = document.objects;
  const issues: LayoutIssue[] = layoutReferenceErrors(layout, objects).map(
    (message) => ({ code: "invalid_metadata", objectIds: [], message }),
  );
  const intentional: LayoutReport["intentional"] = [];
  for (const object of objects)
    if (!insideCanvas(objectBounds(object), padding))
      issues.push({
        code: "outside_canvas",
        objectIds: [object.id],
        message: `${object.id} extends beyond the canvas margin.`,
      });
  for (const relationship of layout.labels) {
    const label = objects.find((o) => o.id === relationship.labelId),
      container = objects.find((o) => o.id === relationship.containerId);
    if (label && container && !containsLabel(container, label))
      issues.push({
        code: "label_outside_container",
        objectIds: [label.id, container.id],
        message: `${label.id} no longer fits inside ${container.id}.`,
      });
  }
  for (let i = 0; i < objects.length; i++)
    for (let j = i + 1; j < objects.length; j++) {
      const a = objects[i],
        b = objects[j];
      if (!objectsOverlap(a, b)) continue;
      const matches = (x: string, y: string) =>
        (x === a.id && y === b.id) || (x === b.id && y === a.id);
      let reason = layout.allowedOverlaps.find((p) =>
        matches(p.a, p.b),
      )?.reason;
      const label = layout.labels.find((p) =>
        matches(p.labelId, p.containerId),
      );
      if (!reason && label) {
        const l = a.id === label.labelId ? a : b,
          c = a.id === label.containerId ? a : b;
        if (containsLabel(c, l))
          reason = "Label intentionally contained in its shape.";
      }
      if (!reason) {
        const connector = layout.connectors.find(
          (c) =>
            (c.objectId === a.id && [c.fromId, c.toId].includes(b.id)) ||
            (c.objectId === b.id && [c.fromId, c.toId].includes(a.id)),
        );
        if (connector) {
          const edge = a.id === connector.objectId ? a : b,
            node = edge === a ? b : a;
          if (!edgePenetrates(edge, node))
            reason = "Connector touches its endpoint boundary.";
        }
      }
      if (reason) intentional.push({ objectIds: [a.id, b.id], reason });
      else
        issues.push({
          code: "overlap",
          objectIds: [a.id, b.id],
          message: `${a.id} overlaps ${b.id}.`,
        });
    }
  return {
    issues,
    intentional,
    bounds: objects.length ? unionBounds(objects.map(objectBounds)) : null,
  };
}

export function groupBounds(
  document: BoardDocument,
  objectOrGroupId: string,
): Bounds {
  return unionBounds(resolveItem(document, objectOrGroupId).map(objectBounds));
}
function resolveItem(document: BoardDocument, id: string): BoardObject[] {
  const object = document.objects.find((o) => o.id === id);
  if (object) return [object];
  const group = document.layout?.groups.find((g) => g.id === id);
  if (!group) throw new Error(`Unknown layout item: ${id}`);
  return group.objectIds.map((key) => {
    const member = document.objects.find((o) => o.id === key);
    if (!member) throw new Error(`Missing group member: ${key}`);
    return member;
  });
}
function prefix(value?: string) {
  const id = value ?? crypto.randomUUID();
  identifierSchema.parse(id);
  if (id.length > 40)
    throw new Error("Layout command prefix must be at most 40 characters.");
  return id;
}
function requireFinite(values: number[]) {
  if (values.some((v) => !Number.isFinite(v)))
    throw new Error("Layout values must be finite.");
}
function requirePadding(padding: number) {
  requireFinite([padding]);
  if (padding < 0 || padding > 200)
    throw new Error("Canvas padding must be between 0 and 200.");
}

export type LayoutPlan = {
  commands: DrawingCommand[];
  document: BoardDocument;
  report: LayoutReport;
};
function replay(
  document: BoardDocument,
  commands: DrawingCommand[],
): BoardDocument {
  if (!commands.length) return document;
  const result = executeCommands(document, commands);
  if (!result.ok) throw new Error(result.error);
  return result.document;
}

function sideDirection(side: PortSide, fallback: Point): Point {
  return side === "auto"
    ? fallback
    : side === "left"
      ? { x: -1, y: 0 }
      : side === "right"
        ? { x: 1, y: 0 }
        : side === "top"
          ? { x: 0, y: -1 }
          : { x: 0, y: 1 };
}
function connectorGeometry(
  document: BoardDocument,
  connector: LayoutConnector,
  edge: BoardObject,
  label?: BoardObject,
) {
  const from = document.objects.find((o) => o.id === connector.fromId),
    to = document.objects.find((o) => o.id === connector.toId);
  if (!from || !to || !isEdge(edge))
    throw new Error("Connector references must resolve to shapes and an edge.");
  const a = center(dataBounds(from.data)),
    b = center(dataBounds(to.data));
  const start = boundaryPort(
    from,
    sideDirection(connector.fromSide, { x: b.x - a.x, y: b.y - a.y }),
    connector.gap,
  );
  const end = boundaryPort(
    to,
    sideDirection(connector.toSide, { x: a.x - b.x, y: a.y - b.y }),
    connector.gap,
  );
  if (edge.data.kind !== "line" && edge.data.kind !== "arrow")
    throw new Error("Expected an edge.");
  const routed = boardObjectSchema.parse({
    ...edge,
    data: {
      kind: edge.data.kind,
      x1: start.x,
      y1: start.y,
      x2: end.x,
      y2: end.y,
    },
  });
  if (!insideCanvas(objectBounds(routed)))
    throw new Error("Connector does not fit on the canvas.");
  if (edgePenetrates(routed, from) || edgePenetrates(routed, to))
    throw new Error(
      "Connector passes through its endpoint; choose another port.",
    );
  const obstacles = document.objects.filter(
    (o) => ![edge.id, label?.id, from.id, to.id].includes(o.id),
  );
  if (obstacles.some((o) => !isEdge(o) && objectsOverlap(routed, o)))
    throw new Error(
      "Straight connector crosses another object; move nodes or choose other ports.",
    );
  if (!label) return { edge: routed };
  if (label.data.kind !== "text" && label.data.kind !== "equation")
    throw new Error("Expected a label.");
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (!length) throw new Error("Connector is too short to label.");
  const normal = {
    x: -(end.y - start.y) / length,
    y: (end.x - start.x) / length,
  };
  const offset =
    connector.labelGap +
    (Math.abs(normal.x) * label.data.width +
      Math.abs(normal.y) * label.data.height) /
      2;
  for (const t of [0.5, 0.35, 0.65])
    for (const sign of [-1, 1]) {
      const x =
        start.x +
        (end.x - start.x) * t +
        sign * normal.x * offset -
        label.data.width / 2;
      const y =
        start.y +
        (end.y - start.y) * t +
        sign * normal.y * offset -
        label.data.height / 2;
      const parsed = boardObjectSchema.safeParse({
        ...label,
        data: { ...label.data, x, y },
      });
      if (!parsed.success || !insideCanvas(objectBounds(parsed.data))) continue;
      if (
        ![from, to, routed, ...obstacles].some((o) =>
          objectsOverlap(parsed.data, o),
        )
      )
        return { edge: routed, label: parsed.data };
    }
  throw new Error("No collision-free space for connector label.");
}

/** Generate existing move/update commands, refreshing dependent connectors after node movement. */
function finishMoves(
  document: BoardDocument,
  moves: DrawingCommand[],
  commandPrefix: string,
  padding: number,
): LayoutPlan {
  let next = replay(document, moves);
  const commands = [...moves];
  for (const [i, c] of (next.layout?.connectors ?? []).entries()) {
    const old = next.objects.find((o) => o.id === c.objectId)!;
    const label = next.objects.find((o) => o.id === c.labelId);
    const routed = connectorGeometry(next, c, old, label);
    const updates: DrawingCommand[] = [
      {
        type: "update_object",
        commandId: `${commandPrefix}-edge-${i}`,
        objectId: old.id,
        expectedRevision: old.revision,
        data: routed.edge.data,
      },
    ];
    if (routed.label && label)
      updates.push({
        type: "update_object",
        commandId: `${commandPrefix}-label-${i}`,
        objectId: label.id,
        expectedRevision: label.revision,
        data: routed.label.data,
      });
    next = replay(next, updates);
    commands.push(...updates);
  }
  if (commands.length > 200)
    throw new Error("Layout exceeds the 200-command batch budget.");
  if (next.objects.some((o) => !insideCanvas(objectBounds(o), padding)))
    throw new Error(
      "Diagram does not fit the canvas margin; reduce spacing/size or start another board.",
    );
  return { commands, document: next, report: inspectLayout(next, padding) };
}
function translatedMoves(
  document: BoardDocument,
  items: string[],
  deltas: Point[],
  commandPrefix: string,
): DrawingCommand[] {
  const seen = new Set<string>();
  return items.flatMap((id, index) =>
    resolveItem(document, id).map((o) => {
      if (seen.has(o.id))
        throw new Error("Layout items must have disjoint members.");
      seen.add(o.id);
      const b = dataBounds(o.data);
      return {
        type: "move_object" as const,
        commandId: `${commandPrefix}-move-${seen.size}`,
        objectId: o.id,
        expectedRevision: o.revision,
        x: b.x + deltas[index].x,
        y: b.y + deltas[index].y,
      };
    }),
  );
}
export type StackOptions = {
  x: number;
  y: number;
  gap?: number;
  align?: "start" | "center" | "end";
  padding?: number;
  commandPrefix?: string;
};
function stack(
  document: BoardDocument,
  items: string[],
  axis: "horizontal" | "vertical",
  options: StackOptions,
): LayoutPlan {
  if (!items.length) throw new Error("Layout needs at least one item.");
  const gap = options.gap ?? 32,
    padding = options.padding ?? 24;
  requireFinite([options.x, options.y, gap]);
  requirePadding(padding);
  if (gap < 0) throw new Error("Spacing cannot be negative.");
  const bounds = items.map((id) => groupBounds(document, id));
  const crossSize = Math.max(
    ...bounds.map((b) => (axis === "horizontal" ? b.height : b.width)),
  );
  let cursor = axis === "horizontal" ? options.x : options.y;
  const deltas = bounds.map((b) => {
    const available = crossSize - (axis === "horizontal" ? b.height : b.width);
    const cross =
      (options.align ?? "center") === "center"
        ? available / 2
        : options.align === "end"
          ? available
          : 0;
    const target =
      axis === "horizontal"
        ? { x: cursor, y: options.y + cross }
        : { x: options.x + cross, y: cursor };
    cursor += (axis === "horizontal" ? b.width : b.height) + gap;
    return { x: target.x - b.x, y: target.y - b.y };
  });
  const id = prefix(options.commandPrefix);
  return finishMoves(
    document,
    translatedMoves(document, items, deltas, id),
    id,
    padding,
  );
}
export const layoutHorizontal = (
  document: BoardDocument,
  items: string[],
  options: StackOptions,
) => stack(document, items, "horizontal", options);
export const layoutVertical = (
  document: BoardDocument,
  items: string[],
  options: StackOptions,
) => stack(document, items, "vertical", options);

export function alignItems(
  document: BoardDocument,
  items: string[],
  alignment: "left" | "right" | "top" | "bottom" | "center-x" | "center-y",
  options: {
    coordinate?: number;
    padding?: number;
    commandPrefix?: string;
  } = {},
): LayoutPlan {
  if (!items.length) throw new Error("Alignment needs items.");
  const bounds = items.map((id) => groupBounds(document, id)),
    all = unionBounds(bounds);
  const horizontal = ["left", "right", "center-x"].includes(alignment);
  const position = (b: Bounds) =>
    alignment === "left"
      ? b.x
      : alignment === "right"
        ? b.x + b.width
        : alignment === "top"
          ? b.y
          : alignment === "bottom"
            ? b.y + b.height
            : alignment === "center-x"
              ? b.x + b.width / 2
              : b.y + b.height / 2;
  const coordinate = options.coordinate ?? position(all),
    padding = options.padding ?? 24,
    id = prefix(options.commandPrefix);
  requireFinite([coordinate]);
  requirePadding(padding);
  const deltas = bounds.map((b) => ({
    x: horizontal ? coordinate - position(b) : 0,
    y: horizontal ? 0 : coordinate - position(b),
  }));
  return finishMoves(
    document,
    translatedMoves(document, items, deltas, id),
    id,
    padding,
  );
}
export function fitToCanvas(
  document: BoardDocument,
  items = document.objects.map((o) => o.id),
  padding = 24,
  commandPrefix?: string,
): LayoutPlan {
  requirePadding(padding);
  if (!items.length)
    return { commands: [], document, report: inspectLayout(document, padding) };
  const b = unionBounds(items.map((id) => groupBounds(document, id)));
  if (
    b.width > BOARD_WIDTH - padding * 2 ||
    b.height > BOARD_HEIGHT - padding * 2
  )
    throw new Error(
      "Diagram is larger than the usable canvas; translation cannot fit it.",
    );
  const target = {
    x: Math.min(Math.max(b.x, padding), BOARD_WIDTH - padding - b.width),
    y: Math.min(Math.max(b.y, padding), BOARD_HEIGHT - padding - b.height),
  };
  const id = prefix(commandPrefix);
  return finishMoves(
    document,
    translatedMoves(
      document,
      items,
      items.map(() => ({ x: target.x - b.x, y: target.y - b.y })),
      id,
    ),
    id,
    padding,
  );
}

export function connectObjects(
  document: BoardDocument,
  fromId: string,
  toId: string,
  options: {
    id: string;
    fromSide?: PortSide;
    toSide?: PortSide;
    gap?: number;
    labelGap?: number;
    label?: { id: string; text: string; width?: number; height?: number };
  },
): LayoutPlan & { connector: LayoutConnector } {
  const connector: LayoutConnector = {
    objectId: options.id,
    fromId,
    toId,
    fromSide: options.fromSide ?? "auto",
    toSide: options.toSide ?? "auto",
    gap: options.gap ?? 8,
    labelGap: options.labelGap ?? 10,
    ...(options.label ? { labelId: options.label.id } : {}),
  };
  const from = document.objects.find((o) => o.id === fromId),
    to = document.objects.find((o) => o.id === toId);
  if (
    !from ||
    !to ||
    isEdge(from) ||
    isEdge(to) ||
    ["text", "equation"].includes(from.data.kind) ||
    ["text", "equation"].includes(to.data.kind)
  )
    throw new Error("Connections require two existing shapes.");
  const edge = boardObjectSchema.parse({
    id: options.id,
    author: "tutor",
    sourceTurnId: null,
    revision: 1,
    highlighted: false,
    style: { stroke: "blue", fill: "none", strokeWidth: 3 },
    data: { kind: "arrow", x1: 0, y1: 0, x2: 1, y2: 1 },
  });
  const label = options.label
    ? boardObjectSchema.parse({
        ...edge,
        id: options.label.id,
        data: {
          kind: "text",
          x: 0,
          y: 0,
          width: options.label.width ?? 130,
          height: options.label.height ?? 32,
          text: options.label.text,
          fontSize: 20,
        },
      })
    : undefined;
  const routed = connectorGeometry(document, connector, edge, label);
  const commands: DrawingCommand[] = [
    {
      type: "draw_arrow",
      commandId: `${options.id}-draw`,
      id: edge.id,
      data: routed.edge.data as Extract<BoardObject["data"], { kind: "arrow" }>,
      style: edge.style,
    },
  ];
  if (routed.label)
    commands.push({
      type: "write_text",
      commandId: `${options.label!.id}-write`,
      id: routed.label.id,
      data: routed.label.data as Extract<BoardObject["data"], { kind: "text" }>,
    });
  const next = replay(document, commands);
  next.layout = {
    ...(document.layout ?? emptyLayout()),
    connectors: [...(document.layout?.connectors ?? []), connector],
  };
  // Validate metadata through the same boundary used by restored snapshots.
  const checked = layoutReferenceErrors(next.layout, next.objects);
  if (checked.length) throw new Error(checked.join(" "));
  const validated = boardDocumentSchema.parse(next);
  return {
    commands,
    document: validated,
    connector,
    report: inspectLayout(validated),
  };
}

export function addGroup(
  document: BoardDocument,
  id: string,
  objectIds: string[],
): BoardDocument {
  const layout: LayoutMetadata = {
    ...(document.layout ?? emptyLayout()),
    groups: [...(document.layout?.groups ?? []), { id, objectIds }],
  };
  const errors = layoutReferenceErrors(layout, document.objects);
  identifierSchema.parse(id);
  if (errors.length) throw new Error(errors.join(" "));
  return boardDocumentSchema.parse({ ...document, layout });
}

export function labelInside(
  document: BoardDocument,
  containerId: string,
  options: {
    id: string;
    text: string;
    width?: number;
    padding?: number;
    fontSize?: 20 | 28 | 36 | 48;
  },
): LayoutPlan {
  const container = document.objects.find((o) => o.id === containerId);
  if (
    !container ||
    isEdge(container) ||
    ["text", "equation"].includes(container.data.kind)
  )
    throw new Error("Label container must be an existing shape.");
  const padding = options.padding ?? 12,
    fontSize = options.fontSize ?? 20;
  requirePadding(padding);
  const b = dataBounds(container.data),
    c = center(b);
  const maxWidth =
    container.data.kind === "circle"
      ? container.data.radius * Math.SQRT2 - 2 * padding
      : b.width - 2 * padding;
  const width =
      options.width ??
      Math.min(maxWidth, estimatedTextWidth(options.text, fontSize)),
    height = textHeight(options.text, width, fontSize);
  requireFinite([width, height]);
  if (width <= 0 || width > maxWidth || height > b.height - 2 * padding)
    throw new Error("Label is too large for its container.");
  const command: DrawingCommand = {
    type: "write_text",
    commandId: `${options.id}-write`,
    id: options.id,
    data: {
      kind: "text",
      x: c.x - width / 2,
      y: c.y - height / 2,
      width,
      height,
      text: options.text,
      fontSize,
    },
  };
  const next = replay(document, [command]),
    label = next.objects.find((o) => o.id === options.id)!;
  if (!containsLabel(container, label))
    throw new Error("Label does not fit inside the actual shape.");
  const layout = {
    ...(next.layout ?? emptyLayout()),
    labels: [
      ...(next.layout?.labels ?? []),
      { labelId: label.id, containerId },
    ],
  };
  const result = boardDocumentSchema.parse({ ...next, layout });
  return {
    commands: [command],
    document: result,
    report: inspectLayout(result),
  };
}
