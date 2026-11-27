import { z } from "zod";
import { identifierSchema as id } from "./identifiers";

export const portSideSchema = z.enum([
  "auto",
  "left",
  "right",
  "top",
  "bottom",
]);
export const layoutMetadataSchema = z.strictObject({
  groups: z
    .array(z.strictObject({ id, objectIds: z.array(id).min(1).max(200) }))
    .max(100),
  labels: z.array(z.strictObject({ labelId: id, containerId: id })).max(200),
  connectors: z
    .array(
      z.strictObject({
        objectId: id,
        fromId: id,
        toId: id,
        labelId: id.nullish(),
        fromSide: portSideSchema,
        toSide: portSideSchema,
        gap: z.number().finite().min(0).max(100),
        labelGap: z.number().finite().min(0).max(100),
      }),
    )
    .max(200),
  allowedOverlaps: z
    .array(
      z.strictObject({
        a: id,
        b: id,
        reason: z.string().trim().min(1).max(160),
      }),
    )
    .max(400),
});
export type LayoutMetadata = z.infer<typeof layoutMetadataSchema>;
export type LayoutConnector = LayoutMetadata["connectors"][number];
export type PortSide = z.infer<typeof portSideSchema>;
export const emptyLayout = (): LayoutMetadata => ({
  groups: [],
  labels: [],
  connectors: [],
  allowedOverlaps: [],
});

export function layoutReferenceErrors(
  layout: LayoutMetadata,
  objects: { id: string; data: { kind: string } }[],
): string[] {
  const kinds = new Map(objects.map((o) => [o.id, o.data.kind]));
  const errors: string[] = [],
    members = new Set<string>(),
    groupIds = new Set<string>(),
    labels = new Set<string>(),
    edges = new Set<string>(),
    pairs = new Set<string>();
  const known = (ids: string[]) => ids.every((key) => kinds.has(key));
  for (const group of layout.groups) {
    if (groupIds.has(group.id) || kinds.has(group.id))
      errors.push("Group IDs must be unique and distinct from object IDs.");
    groupIds.add(group.id);
    for (const key of group.objectIds) {
      if (!kinds.has(key) || members.has(key))
        errors.push(
          "Each group member must exist and belong to only one flat group.",
        );
      members.add(key);
    }
  }
  for (const label of layout.labels) {
    if (
      !known([label.labelId, label.containerId]) ||
      !["text", "equation"].includes(kinds.get(label.labelId) ?? "") ||
      ["text", "equation", "line", "arrow"].includes(
        kinds.get(label.containerId) ?? "",
      ) ||
      labels.has(label.labelId)
    )
      errors.push(
        "Labels need a unique text/equation object and a shape container.",
      );
    labels.add(label.labelId);
  }
  for (const edge of layout.connectors) {
    if (
      !known([edge.objectId, edge.fromId, edge.toId]) ||
      new Set([edge.objectId, edge.fromId, edge.toId]).size !== 3 ||
      !["line", "arrow"].includes(kinds.get(edge.objectId) ?? "") ||
      [edge.fromId, edge.toId].some((key) =>
        ["line", "arrow", "text", "equation"].includes(kinds.get(key) ?? ""),
      ) ||
      edges.has(edge.objectId)
    )
      errors.push(
        "Connectors need a unique edge and two distinct shape endpoints.",
      );
    if (
      edge.labelId != null &&
      (!known([edge.labelId]) ||
        !["text", "equation"].includes(kinds.get(edge.labelId) ?? ""))
    )
      errors.push("Connector label must reference text or an equation.");
    edges.add(edge.objectId);
  }
  for (const pair of layout.allowedOverlaps) {
    const key = [pair.a, pair.b].sort().join(":");
    if (!known([pair.a, pair.b]) || pair.a === pair.b || pairs.has(key))
      errors.push(
        "Intentional overlap pairs must be unique and reference distinct existing objects.",
      );
    pairs.add(key);
  }
  return errors;
}

/** Erase/clear prune stale intent without changing surviving geometry or command semantics. */
export function pruneLayout(
  layout: LayoutMetadata,
  objects: { id: string }[],
): LayoutMetadata {
  const ids = new Set(objects.map((o) => o.id));
  return {
    groups: layout.groups
      .map((g) => ({
        ...g,
        objectIds: g.objectIds.filter((id) => ids.has(id)),
      }))
      .filter((g) => g.objectIds.length),
    labels: layout.labels.filter(
      (l) => ids.has(l.labelId) && ids.has(l.containerId),
    ),
    connectors: layout.connectors
      .filter((c) => [c.objectId, c.fromId, c.toId].every((id) => ids.has(id)))
      .map((c) =>
        c.labelId && !ids.has(c.labelId) ? { ...c, labelId: null } : c,
      ),
    allowedOverlaps: layout.allowedOverlaps.filter(
      (p) => ids.has(p.a) && ids.has(p.b),
    ),
  };
}
