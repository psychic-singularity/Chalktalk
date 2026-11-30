import { segmentPlanSchema } from "../session/schema";

/** Authored teaching content, never substituted for failed live generation. */
export const circlePlan = segmentPlanSchema.parse({
  narration:
    "The circumference is the curved boundary of a circle. The center is the point equally far from every point on that boundary. The radius joins the center to the circumference.",
  operations: [
    {
      type: "draw_circle",
      commandId: "circle-circumference-action",
      id: "circle-circumference",
      data: { kind: "circle", x: 520, y: 390, radius: 220 },
      style: { stroke: "blue", fill: "none", strokeWidth: 4 },
      durationMs: 1000,
      semantic: { label: "Circumference", role: "circumference" },
    },
    {
      type: "draw_circle",
      commandId: "circle-center-action",
      id: "circle-center",
      data: { kind: "circle", x: 520, y: 390, radius: 5 },
      style: { stroke: "red", fill: "red", strokeWidth: 4 },
      durationMs: 200,
      semantic: {
        label: "Center",
        role: "center",
        relationships: [{ type: "part_of", targetId: "circle-circumference" }],
      },
    },
    {
      type: "draw_line",
      commandId: "circle-radius-action",
      id: "circle-radius",
      data: { kind: "line", x1: 520, y1: 390, x2: 740, y2: 390 },
      style: { stroke: "green", fill: "none", strokeWidth: 4 },
      durationMs: 800,
      semantic: {
        label: "Radius",
        role: "radius",
        relationships: [{ type: "connects_to", targetId: "circle-center" }],
      },
    },
  ],
  cues: [
    {
      cueId: "circumference-cue",
      phrase: "circumference",
      operationIndices: [0],
    },
    { cueId: "center-cue", phrase: "center", operationIndices: [1] },
    { cueId: "radius-cue", phrase: "radius", operationIndices: [2] },
  ],
  isFinal: true,
  continuation: "complete",
});

/** Twenty fixture actions: the final seventeen test stable simultaneous dispatch. */
export const timingFixturePlan = segmentPlanSchema.parse({
  ...circlePlan,
  narration: `${circlePlan.narration} Observe the center.`,
  operations: [
    ...circlePlan.operations,
    ...Array.from({ length: 17 }, (_, index) => ({
      type: "highlight_object",
      commandId: `circle-pulse-${index}`,
      objectId: "circle-center",
      active: index % 2 === 0,
    })),
  ],
  cues: [
    ...circlePlan.cues,
    {
      cueId: "observe-cue",
      phrase: "Observe",
      operationIndices: Array.from({ length: 17 }, (_, index) => index + 3),
    },
  ],
});
