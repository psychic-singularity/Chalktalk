import {
  boardDataSchema,
  boardDocumentSchema,
  commandBatchSchema,
  dataBounds,
  DEFAULT_STYLE,
  isCreateCommand,
  type BoardData,
  type BoardDocument,
  type DrawingCommand,
} from "./schema";
import { pruneLayout } from "./layout-schema";
import { pruneSemanticReferences } from "./semantics";

export function emptyBoard(): BoardDocument {
  return {
    protocolVersion: "1.0",
    revision: 0,
    objects: [],
    tombstones: [],
    appliedCommands: [],
  };
}

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object")
    return `{${Object.entries(value)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`)
      .join(",")}}`;
  return JSON.stringify(value);
}

function translated(data: BoardData, x: number, y: number): BoardData {
  const bounds = dataBounds(data),
    dx = x - bounds.x,
    dy = y - bounds.y;
  if (data.kind === "line" || data.kind === "arrow")
    return boardDataSchema.parse({
      ...data,
      x1: data.x1 + dx,
      y1: data.y1 + dy,
      x2: data.x2 + dx,
      y2: data.y2 + dy,
    });
  if (data.kind === "polygon")
    return boardDataSchema.parse({
      ...data,
      points: data.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    });
  return boardDataSchema.parse({ ...data, x: data.x + dx, y: data.y + dy });
}

export function applyCommand(
  document: BoardDocument,
  command: DrawingCommand,
  makeId: () => string = () => crypto.randomUUID(),
): { document: BoardDocument; createdId?: string } {
  const previous = document.appliedCommands.find(
    (c) => c.commandId === command.commandId,
  );
  if (previous) {
    if (canonical(previous) !== canonical(command))
      throw new Error("Command ID was already used with different content.");
    return { document };
  }
  let objects = document.objects,
    tombstones = document.tombstones;
  let createdId: string | undefined;
  if (isCreateCommand(command)) {
    const id = command.id ?? makeId();
    if (objects.some((o) => o.id === id) || tombstones.includes(id))
      throw new Error("Object ID already exists or was deleted.");
    createdId = id;
    objects = [
      ...objects,
      {
        id,
        author: command.author ?? "tutor",
        sourceTurnId: command.sourceTurnId ?? null,
        revision: 1,
        highlighted: false,
        style: command.style ?? { ...DEFAULT_STYLE },
        data: command.data,
        ...(command.semantic !== undefined
          ? { semantic: command.semantic }
          : {}),
      },
    ];
  } else if (command.type === "clear_board") {
    const removed = objects.filter(
      (o) => command.scope === "all" || o.author === "tutor",
    );
    tombstones = [...tombstones, ...removed.map((o) => o.id)];
    objects = objects.filter((o) => !removed.includes(o));
  } else {
    const object = objects.find((o) => o.id === command.objectId);
    if (!object) throw new Error("Unknown object ID.");
    if (
      command.expectedRevision != null &&
      command.expectedRevision !== object.revision
    )
      throw new Error("Object revision conflict.");
    if (object.author === "student" && command.type !== "highlight_object")
      throw new Error("Tutor commands cannot modify student work.");
    if (command.type === "erase_object") {
      objects = objects.filter((o) => o.id !== object.id);
      tombstones = [...tombstones, object.id];
    } else {
      let next = { ...object, revision: object.revision + 1 };
      switch (command.type) {
        case "highlight_object":
          next = { ...next, highlighted: command.active };
          break;
        case "move_object":
          next = {
            ...next,
            data: translated(object.data, command.x, command.y),
          };
          break;
        case "update_object":
          if (command.data && command.data.kind !== object.data.kind)
            throw new Error("Updates cannot change object kind.");
          next = {
            ...next,
            data: command.data ?? object.data,
            style: command.style ?? object.style,
            ...(command.semantic !== undefined
              ? { semantic: command.semantic }
              : {}),
          };
          break;
        default: {
          const unreachable: never = command;
          throw new Error(`Unsupported command: ${unreachable}`);
        }
      }
      objects = objects.map((o) => (o.id === object.id ? next : o));
    }
  }
  if (command.type === "erase_object" || command.type === "clear_board")
    objects = pruneSemanticReferences(objects);
  const next = boardDocumentSchema.parse({
    ...document,
    objects,
    tombstones,
    ...(document.layout
      ? { layout: pruneLayout(document.layout, objects) }
      : {}),
    revision: document.revision + 1,
    appliedCommands: [...document.appliedCommands, command],
  });
  return { document: next, createdId };
}

export type ExecutionResult =
  | {
      ok: true;
      document: BoardDocument;
      createdIds: string[];
      animations: Record<string, number>;
    }
  | { ok: false; error: string };

/** Validate then apply atomically: one bad command leaves the original board intact. */
export function executeCommands(
  document: BoardDocument,
  input: unknown,
  makeId?: () => string,
): ExecutionResult {
  const parsed = commandBatchSchema.safeParse(input);
  if (!parsed.success)
    return {
      ok: false,
      error: parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; "),
    };
  try {
    let next = document;
    const createdIds: string[] = [],
      animations: Record<string, number> = {};
    for (const command of parsed.data) {
      const result = applyCommand(next, command, makeId);
      next = result.document;
      if (result.createdId && isCreateCommand(command)) {
        createdIds.push(result.createdId);
        animations[result.createdId] = command.durationMs ?? 700;
      }
    }
    return { ok: true, document: next, createdIds, animations };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Invalid command batch.",
    };
  }
}

export function restoreDocument(json: string): BoardDocument {
  if (new TextEncoder().encode(json).length > 1_048_576)
    throw new Error("Snapshot exceeds 1 MiB.");
  return boardDocumentSchema.parse(JSON.parse(json));
}
