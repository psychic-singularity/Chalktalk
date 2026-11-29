import { z } from "zod";
import { identifierSchema } from "./identifiers";
import type { BoardObject } from "./schema";

/** Meaning is metadata, never executable drawing or natural-language resolution. */
export const semanticMetadataSchema = z
  .strictObject({
    label: z.string().trim().min(1).max(160),
    role: z
      .string()
      .regex(/^[a-z][a-z0-9_-]{0,47}$/)
      .refine(
        (value) => !/\s/.test(value),
        "Role must be a lowercase ASCII slug.",
      ),
    relationships: z
      .array(
        z.strictObject({
          type: z.enum([
            "parent_of",
            "child_of",
            "part_of",
            "labels",
            "connects_to",
            "explains",
          ]),
          targetId: identifierSchema,
        }),
      )
      .max(16)
      .optional(),
  })
  .superRefine((value, ctx) => {
    const keys = (value.relationships ?? []).map(
      (r) => `${r.type}:${r.targetId}`,
    );
    if (new Set(keys).size !== keys.length)
      ctx.addIssue({
        code: "custom",
        message: "Semantic relationships must be unique.",
      });
  });
export type SemanticMetadata = z.infer<typeof semanticMetadataSchema>;

export function semanticReferenceErrors(
  objects: { id: string; semantic?: SemanticMetadata | null }[],
): string[] {
  const ids = new Set(objects.map((o) => o.id));
  const errors: string[] = [];
  for (const o of objects)
    for (const relation of o.semantic?.relationships ?? []) {
      if (!ids.has(relation.targetId) || relation.targetId === o.id)
        errors.push(
          `${o.id}: semantic relationships must reference a different active object.`,
        );
    }
  return errors;
}

/** Only deletion/clear invokes this: invalid new references must be rejected, not repaired. */
export function pruneSemanticReferences(objects: BoardObject[]): BoardObject[] {
  const ids = new Set(objects.map((o) => o.id));
  return objects.map((o) => {
    const semantic = o.semantic;
    if (!semantic?.relationships) return o;
    const relationships = semantic.relationships.filter((r) =>
      ids.has(r.targetId),
    );
    return relationships.length === semantic.relationships.length
      ? o
      : {
          ...o,
          revision: o.revision + 1,
          semantic: { ...semantic, relationships },
        };
  });
}
