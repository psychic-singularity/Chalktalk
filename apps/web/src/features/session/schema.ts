import { z } from "zod";
import {
  boardDocumentSchema,
  boardObjectSchema,
  drawingCommandSchema,
} from "../board/schema";
import { layoutMetadataSchema } from "../board/layout-schema";
import { hasPhrase } from "../sync/narration";
import { SESSION_STATES } from "./machine";

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/);
const revision = z.number().int().nonnegative();
const requestId = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
export const interruptionCursorSchema = z.strictObject({
  segmentIndex: z.number().int().min(0).max(7),
  playbackId: id,
  audioPositionSeconds: z.number().finite().min(0).max(60),
  appliedOperationCount: z.number().int().min(0).max(30),
});
export const interruptSchema = z.strictObject({
  requestId,
  baseRevision: revision,
  turnId: id.nullable(),
  epoch: revision,
  cursor: interruptionCursorSchema.nullable().default(null),
  pendingRequestId: requestId.nullable().default(null),
  listening: z.boolean().default(false),
});
export const resumeSchema = z.strictObject({
  requestId,
  baseRevision: revision,
  epoch: revision,
});
const cp = (limit: number) =>
  z.string().refine((v) => Array.from(v).length <= limit);
export const languageSchema = z.enum(["en", "hi", "hinglish"]);
export const preferencesSchema = z.strictObject({
  language: languageSchema,
  pace: z.enum(["slow", "normal", "fast"]),
  captionsEnabled: z.boolean(),
  proficiency: z
    .enum(["unspecified", "beginner", "intermediate", "advanced"])
    .default("unspecified"),
  academicTerminologyLanguage: z.literal("en").default("en"),
});
const conceptId = id;
export const lessonSchema = z.strictObject({
  lessonId: id,
  topic: cp(160).refine((v) => v.length > 0),
  learningObjectives: z
    .array(cp(200).refine((v) => v.length > 0))
    .min(1)
    .max(6),
  outline: z
    .array(cp(160).refine((v) => v.length > 0))
    .max(8)
    .nullable()
    .default(null),
});
export const sourceReferenceSchema = z.strictObject({
  documentId: id,
  page: z.number().int().min(1).max(100),
  chunkId: id,
});
export const documentExcerptSchema = sourceReferenceSchema.extend({
  text: cp(2000).refine((v) => v.length > 0),
});
export const narrationCueSchema = z.strictObject({
  cueId: id,
  phrase: cp(600).refine((v) => v.length > 0),
  occurrence: z.number().int().min(1).max(20).default(1),
  edge: z.enum(["start", "end"]).default("start"),
  operationIndices: z.array(z.number().int().min(0).max(29)).min(1).max(30),
});
const understanding = z.enum(["unknown", "developing", "demonstrated"]);
const misconception = z
  .enum(["suspected", "addressed", "dismissed"])
  .nullable();
export const learnerUpdateSchema = z.strictObject({
  conceptId,
  understanding,
  misconception,
  evidenceMessageId: id,
  evidenceQuote: cp(500)
    .refine((v) => v.length > 0)
    .nullable()
    .default(null),
  description: cp(300)
    .refine((v) => v.length > 0)
    .nullable()
    .default(null),
});
export const teachingStepSchema = z.strictObject({
  conceptId: id,
  prerequisiteConceptIds: z.array(id).max(8).default([]),
  visualPurpose: cp(300).refine((v) => v.length > 0),
});
export const teachingFocusSchema = z.strictObject({
  conceptId: id,
  prerequisiteConceptIds: z.array(id).max(8).default([]),
  goal: cp(300).refine((v) => v.length > 0),
  review: z.boolean().default(false),
});
const segmentPlanObject = z.strictObject({
  teaching: teachingStepSchema.nullable().default(null),
  protocolVersion: z.literal("1.0").default("1.0"),
  narration: cp(600).refine((v) => v.trim().length > 0 && !/[<>]/.test(v)),
  operations: z.array(drawingCommandSchema).max(30),
  isFinal: z.boolean(),
  check: cp(200).nullable().default(null),
  learnerUpdate: learnerUpdateSchema.nullable().default(null),
  lesson: lessonSchema.nullable().default(null),
  cues: z.array(narrationCueSchema).max(30).default([]),
  referencedObjectIds: z.array(id).max(100).default([]),
  sourceReferences: z.array(sourceReferenceSchema).max(5).default([]),
  continuation: z
    .enum(["continue", "awaiting_answer", "complete"])
    .nullable()
    .default(null),
  layout: layoutMetadataSchema.nullable().default(null),
});
function validatePlan(
  plan: z.infer<typeof segmentPlanObject>,
  ctx: z.RefinementCtx,
) {
  const ids = plan.cues.map((c) => c.cueId);
  const indices = plan.cues.flatMap((c) => c.operationIndices);
  const invalid =
    new Set(ids).size !== ids.length ||
    new Set(indices).size !== indices.length ||
    (plan.cues.length > 0 &&
      (indices.length !== plan.operations.length ||
        indices.some((v, i) => v !== i))) ||
    plan.cues.some((c) => !hasPhrase(plan.narration, c.phrase, c.occurrence)) ||
    (plan.teaching !== null &&
      (!plan.teaching.visualPurpose.trim() ||
        !plan.narration.includes(plan.teaching.visualPurpose))) ||
    new Set(plan.referencedObjectIds).size !==
      plan.referencedObjectIds.length ||
    (plan.continuation !== null &&
      (plan.continuation === "continue") === plan.isFinal) ||
    (plan.continuation === "awaiting_answer" && !plan.check);
  if (invalid)
    ctx.addIssue({
      code: "custom",
      message: "Invalid cues, references or continuation",
    });
}
export const segmentPlanSchema = segmentPlanObject.superRefine(validatePlan);
export const textSegmentSchema = segmentPlanObject
  .extend({
    segmentId: id,
    index: z.number().int().min(0).max(7),
    lessonId: id.nullable().default(null),
    turnId: id.nullable().default(null),
  })
  .superRefine(validatePlan);
export const turnSchema = z.strictObject({
  protocolVersion: z.literal("1.0").default("1.0"),
  turnId: id,
  epoch: revision,
  mode: z.enum(["fixture", "live"]),
  status: z.enum(["generating", "complete", "failed", "interrupted"]),
  segments: z.array(textSegmentSchema).max(8),
  acknowledgedIndex: z.number().int().min(-1).max(7),
  hasMore: z.boolean(),
  error: z
    .strictObject({
      code: z.string(),
      message: z.string(),
      retryable: z.boolean(),
    })
    .nullable(),
  preparingIndex: z.number().int().min(0).max(7).nullable().default(null),
  timings: z
    .array(
      z.strictObject({
        segmentIndex: z.number().int().min(0).max(7),
        generationMs: z.number().finite().min(0).max(120000),
        llmMs: z.number().finite().min(0).max(120000).nullable(),
        prefetched: z.boolean(),
        outcome: z.enum(["ready", "failed"]),
      }),
    )
    .max(8)
    .default([]),
  lesson: lessonSchema.nullable().default(null),
});
export const messageSchema = z.strictObject({
  interrupted: z.boolean().default(false),
  sourceReferences: z.array(sourceReferenceSchema).max(5).default([]),
  id,
  role: z.enum(["student", "tutor"]),
  turnId: id,
  text: cp(2000),
  check: cp(200).nullable().default(null),
});
export const conceptSchema = z.strictObject({
  conceptId,
  understanding,
  weakConcept: z.boolean(),
  misconception,
  evidenceMessageIds: z.array(id).max(200),
  description: cp(300).nullable().default(null),
  assessment: z
    .enum(["scripted_rubric", "model_hypothesis"])
    .default("scripted_rubric"),
});
export const sessionSchema = preferencesSchema.extend({
  state: z.enum(SESSION_STATES).default("IDLE"),
  currentTurnId: id.nullable().default(null),
  resumeAvailable: z.boolean().default(false),
  interruption: z
    .strictObject({
      turnId: id,
      segmentIndex: z.number().int().min(0).max(7).nullable().default(null),
      audioPositionSeconds: z.number().finite().min(0).max(60).default(0),
      appliedOperationCount: z.number().int().min(0).max(30).default(0),
    })
    .nullable()
    .default(null),
  protocolVersion: z.literal("1.0").default("1.0"),
  id,
  epoch: revision,
  boardRevision: revision,
  learnerRevision: revision,
  activeTurnId: id.nullable(),
  pendingCheckId: id.nullable().default(null),
  expiresAt: z.string(),
  mode: z.enum(["fixture", "live"]),
  board: boardDocumentSchema,
  messages: z.array(messageSchema).max(400),
  concepts: z.array(conceptSchema).max(20),
  lesson: lessonSchema.nullable().default(null),
});
export const teachingContextSchema = preferencesSchema.extend({
  introducedConceptIds: z.array(id).max(32).default([]),
  teachingFocus: teachingFocusSchema.nullable().default(null),
  resolvedReferenceIds: z.array(id).max(30).default([]),
  lesson: lessonSchema,
  turnId: id,
  topic: cp(160).refine((v) => v.length > 0),
  question: cp(2000).refine((v) => v.length > 0),
  studentMessageId: id,
  responseToMessageId: id.nullable(),
  segmentIndex: z.number().int().min(0).max(7),
  remainingSegments: z.number().int().min(1).max(8),
  board: z.strictObject({
    revision,
    objects: z.array(boardObjectSchema).max(100),
    layout: layoutMetadataSchema.nullable().default(null),
  }),
  messages: z.array(messageSchema).max(54),
  completedSegments: z
    .array(
      z.strictObject({
        segmentId: id,
        turnId: id,
        narration: cp(600),
        check: cp(200).nullable().default(null),
        lessonId: id.nullable().default(null),
        teaching: teachingStepSchema.nullable().default(null),
      }),
    )
    .max(48),
  concepts: z.array(conceptSchema).max(20),
  documentContext: z.array(documentExcerptSchema).max(5),
  drawingCommandSchema: z.record(z.string(), z.unknown()),
  commandExamples: z.array(drawingCommandSchema).max(30),
  glossary: z.array(z.string()).max(20),
  summary: z.record(z.string(), z.unknown()),
});
export const prefetchSchema = z.strictObject({
  epoch: revision,
  segmentIndex: z.number().int().min(0).max(7),
});
export const lessonStateSchema = z
  .strictObject({
    session: sessionSchema,
    turn: turnSchema,
  })
  .refine(
    (value) =>
      value.session.epoch === value.turn.epoch &&
      value.session.mode === value.turn.mode &&
      (value.session.activeTurnId === null ||
        value.session.activeTurnId === value.turn.turnId),
    "Lesson snapshot and turn scope do not match",
  );
export type Session = z.infer<typeof sessionSchema>;
export type Turn = z.infer<typeof turnSchema>;
export type Preferences = z.input<typeof preferencesSchema>;
export type TeachingContext = z.infer<typeof teachingContextSchema>;
