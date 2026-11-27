import { emptyLayout, type LayoutMetadata } from "./layout-schema";

/** Explicit intent for the original JSON fixtures; grouping alone never hides collisions. */
export const pythagorasLayout: LayoutMetadata = {
  ...emptyLayout(),
  groups: [
    {
      id: "py-geometry",
      objectIds: ["triangle", "right-angle", "side-a", "side-b", "side-c"],
    },
  ],
  allowedOverlaps: [
    {
      a: "triangle",
      b: "right-angle",
      reason: "Right-angle corner annotation.",
    },
  ],
};
export const binarySearchLayout: LayoutMetadata = {
  ...emptyLayout(),
  groups: Array.from({ length: 7 }, (_, i) => ({
    id: `bs-group-${i}`,
    objectIds: [`cell-${i}`, i === 0 ? "bs-values" : `bs-value${i}`],
  })),
  labels: Array.from({ length: 7 }, (_, i) => ({
    containerId: `cell-${i}`,
    labelId: i === 0 ? "bs-values" : `bs-value${i}`,
  })),
  allowedOverlaps: Array.from({ length: 6 }, (_, i) => ({
    a: `cell-${i}`,
    b: `cell-${i + 1}`,
    reason: "Adjacent array cells intentionally share a border.",
  })),
};
export const neuralNetworkLayout: LayoutMetadata = {
  ...emptyLayout(),
  groups: [
    { id: "nn-input-layer", objectIds: ["input-1", "input-2", "nn-label1"] },
    { id: "nn-hidden-layer", objectIds: ["hidden-1", "hidden-2", "nn-label2"] },
    { id: "nn-output-layer", objectIds: ["output", "nn-label3"] },
  ],
  connectors: [
    ["input-1", "hidden-1"],
    ["input-1", "hidden-2"],
    ["input-2", "hidden-1"],
    ["input-2", "hidden-2"],
    ["hidden-1", "output"],
    ["hidden-2", "output"],
  ].map(([fromId, toId], i) => ({
    objectId: `edge-${i + 1}`,
    fromId,
    toId,
    fromSide: "auto",
    toSide: "auto",
    gap: 0,
    labelGap: 10,
  })),
};
