# Lightweight diagram layout

## Current classroom/compiler polish (D40)

The classroom is board-first on desktop and stacked on mobile. Semantic node labels center within validated boxes. Explicit array_cell labels in compact `index: value [pointer]` form show pointer/value/index rows; long or unknown content uses existing wrapping. Classification uses semantic container relationships, not topic keywords. Fit diagram changes only the camera with padding/max 2x, never coordinates; no automatic camera move occurs during narration. Screen-transform-based pan supports letterboxing. Existing media-clock strokes and interruption behavior remain authoritative.

Backend VisualCompiler retains strict explicit slots, while automatic array cells prefer equal-size horizontal rows. New semantic graphs use centered half-column offsets in an internal placement plan, validated before publication. Supporting annotations prefer a lower band before a 16px actual-dimension free-space search and reserve wrapped capacity. Later steps preserve IDs/geometry. Computed current nodes are indigo and processed nodes green. Existing edge routing remains. No temporary-object lifecycle exists, so nothing is auto-deleted; an exhausted board fails transactionally. Raw commands retain explicit positions. Older M1 helper descriptions below remain valid for those helpers.

Acceptance: from `apps/api`, run `python -m tests.test_visual_polish` to export authored snapshots into ignored `.cache`; against the isolated fixture API/frontend, enable `POLISH_E2E=1` and run `npx playwright test tests/e2e/polish.spec.ts --workers=1`. Every array/BFS/DFS stage is checked for SVG glyph clipping and overlap diagnostics, plus desktop/mobile layout. Current commands/results are in PROGRESS. These snapshots do not establish live generation or speech quality.

This is an M1 whiteboard extension, not an automatic graph solver. It uses existing drawing commands and no new dependencies. The development playground includes **Layout · Flowchart**, **Binary tree**, **Array**, **Geometric figure** and **Neural network**. Select one to see its generated commands and diagram. “Show layout bounds” displays object boxes in pink and group boxes in blue; “Layout diagnostics” separates errors from declared intentional overlaps.

## Modules and use

| Module                 | Responsibility                                                                                                  |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| `layout-geometry.ts`   | Logical painted bounds, group unions, segment/circle/polygon intersection and containment                       |
| `layout.ts`            | Diagnostics, row/column layout, alignment, canvas fitting, groups, contained labels and labeled straight arrows |
| `layout-schema.ts`     | Strict Zod layout metadata, relationship checks and reference pruning                                           |
| `text-layout.ts`       | Shared renderer/layout wrapping and approximate text measurements                                               |
| `layout-examples.ts`   | Five deterministic example compositions, emitted as existing JSON commands plus metadata                        |
| `legacy-layouts.ts`    | Explicit intent for the three original JSON examples                                                            |
| `layout-inspector.tsx` | Development diagnostics, not a production lesson control                                                        |

All helpers take a validated `BoardDocument`. Plans return `{commands, document, report}` without changing the input document or store. Apply `commands` with the existing Zustand `execute()` method. `document` is the simulated result; `report.issues` lists remaining placement problems, including collisions with unrelated objects. Helpers throw on unknown/overlapping layout items, impossible canvas fit, invalid spacing, blocked connectors or insufficient label space. Catch errors at the calling UI boundary; never publish a partial plan.

```ts
import {
  labelInside,
  addGroup,
  layoutHorizontal,
  connectObjects,
} from "./layout";

// Assume the existing drawing API has created rectangles "start" and "finish".
let doc = store.getState().document;
const labeled = labelInside(doc, "start", { id: "start-label", text: "Start" });
store.getState().execute(labeled.commands);
store.getState().setLayout(labeled.document.layout);
doc = addGroup(store.getState().document, "start-node", [
  "start",
  "start-label",
]);
store.getState().setLayout(doc.layout);

const row = layoutHorizontal(doc, ["start-node", "finish"], {
  x: 100,
  y: 200,
  gap: 120,
  align: "center",
  commandPrefix: "intro-row",
});
// Review row.report before applying: unselected objects are not moved automatically.
store.getState().execute(row.commands);

const edge = connectObjects(store.getState().document, "start", "finish", {
  id: "next-edge",
  label: { id: "next-label", text: "next" },
});
store.getState().execute(edge.commands);
store.getState().setLayout(edge.document.layout);
```

Every repeated layout action needs a fresh `commandPrefix` (or omit it for a generated UUID). Reapplying the **same returned command batch** is idempotent; recomputing a different plan under old command IDs is a conflict. Prefixes are limited to 40 ASCII ID characters so generated command IDs remain valid.

## Bounds and collision policy

The canvas remains 1200 × 800 logical units, independent of pan/zoom/CSS pixels. `objectBounds(object)` includes stroke widths, line caps and arrowhead geometry. Text/equation bounds are their declared wrapping/clipping boxes, not just visible glyph ink. Transient highlight halos are excluded from collision occupancy. `groupBounds(doc,id)` unions members and preserves their internal offsets during placement.

Overlap inspection uses a bounding-box broad phase and shape/segment narrow phase. A diagonal connector's entire bounding rectangle is not treated as occupied. Circles use radius geometry; polygons use edges/interiors, including containment checks that reject labels bridging concave notches. Wire-to-wire crossings are ignored by policy. Simple closed polygons are the intended input; this is not a computational-geometry library for holes or arbitrary self-intersections.

`inspectLayout(doc, padding=0)` returns:

- `issues`: `overlap`, `outside_canvas`, `label_outside_container`, or `invalid_metadata` with involved IDs and plain messages.
- `intentional`: intersecting pairs with a reason.
- `bounds`: union of painted object bounds, or null for an empty board.

Grouping does **not** suppress collisions. A label/shape relationship suppresses its overlap only when the label's complete box fits inside the actual shape. A moved-out label gets an error even when it no longer intersects its container. Connector endpoint contact is intentional only when the edge does not pass through the endpoint node. Other pairs need a specific `allowedOverlaps` entry with a nonempty reason, such as a right-angle annotation touching a triangle or array cells sharing a border. Intent never excuses canvas overflow.

Diagnostics are advisory: raw drawing commands retain their original behavior. A hand-authored overlapping drawing is rendered and reported, not silently rearranged or rejected as a protocol error. Schema errors still reject a command/snapshot atomically.

## Layout helpers

- `layoutHorizontal(doc, items, options)` / `layoutVertical(...)`: ordered row/column placement of object IDs or group IDs. Options: `x`, `y`, `gap` (default 32), `align: start|center|end` (default center), canvas `padding` (default 24), `commandPrefix`. Gaps and alignment use painted boxes.
- `alignItems(doc, items, left|right|top|bottom|center-x|center-y, options)`: align an edge/center to `coordinate`, or the corresponding combined-bounds coordinate. Does not distribute the other axis.
- `fitToCanvas(doc, items?, padding=24, commandPrefix?)`: translate a fitting diagram into the usable canvas. It does not shrink fonts/shapes to hide an oversized layout; oversized diagrams fail clearly.
- `addGroup(doc,id,objectIds)`: flat disjoint groups of existing objects. IDs must be unique and distinct from object IDs. Nested groups are intentionally unsupported.
- `labelInside(doc,containerId,{id,text,width?,padding?,fontSize?})`: estimates a centered plain-text box, validates actual containment, emits `write_text`, and returns explicit containment metadata. Oversized labels fail. Equations can use existing `write_equation` plus a `labels` relationship.
- `connectObjects(doc,fromId,toId,{id,label?,fromSide?,toSide?,gap?,labelGap?})`: existing `draw_arrow` plus optional `write_text`, with IDs and endpoint metadata. Auto ports follow the center-to-center direction; cardinal ports are available. Default endpoint gap is 8, label gap 10. Label placement tries bounded midpoint/near-midpoint positions on either side of the line, avoiding nodes, labels and existing wires.

Row/column/alignment/fit plans recompute registered connectors and labels using normal `update_object` commands after moving nodes/groups. A raw `move_object` remains an explicit primitive; it does not solve constraints or automatically reroute connectors. Use the layout helpers for attached-node rearrangement. Direct changes can invalidate containment, which diagnostics report.

Connectors are straight. They do not route around obstacles, so an obstructed connection fails with a request to move nodes or choose ports. Tree/network examples explicitly compose rows/columns and links; there is no general automatic tree/graph placement algorithm.

## Metadata and compatibility

Optional/null `BoardDocument.layout` contains:

```ts
{
  groups: { id, objectIds }[],
  labels: { labelId, containerId }[],
  connectors: {
    objectId, fromId, toId, labelId?,
    fromSide, toSide, gap, labelGap
  }[],
  allowedOverlaps: { a, b, reason }[]
}
```

Zod and Pydantic validate IDs, kinds, uniqueness and references. Limits: 100 groups, 200 members per group (one group per object), 200 label relations, 200 connectors, 400 exceptions, 160 characters per exception reason. Existing board/snapshot size limits still apply. Groups cannot stand in for missing object IDs.

`store.setLayout(input)` validates metadata against current objects and changes layout intent only, without adding drawing commands or advancing drawing revisions. Full snapshots serialize/restore layout intent; plain command arrays alone contain geometry, not grouping/overlap semantics. Old snapshots without `layout` remain valid. Consumers using older strict schemas need the updated document schema to read layout-bearing snapshots. The drawing-command schema/API remains unchanged.

Erase/clear prune dead metadata references in both reducers without cascading object deletion. Deleting a node does not silently delete its label or arrow; surviving objects remain ordinary board objects. Diagram envelopes contain commands and intent, and the playground prunes intent to currently available IDs during stepping.

Placement/intersection algorithms currently run in TypeScript. Python validates/preserves/prunes the same metadata; it does not run a layout solver. Server-side planning/layout enforcement can be added with M2 if needed. No LLM, speech or session API was integrated here.

## Verification and limits

Unit tests cover five diagram families, exact spacing/alignment, group offsets, arrowheads, circle/polygon containment, blocked arrows, out-of-canvas fit, immutable failure, metadata validation/pruning and serialization. Shared `fixtures/board/layout-metadata.json` checks Python/TypeScript acceptance and deletion behavior. Browser tests cover gallery rendering, bounds overlay, snapshot metadata and a displaced label producing an issue. All five finished diagrams have been visually inspected in Chromium.

Text measurement deliberately matches the renderer's approximate wrapping rather than introducing DOM-dependent font metrics or a graph framework. Explicit boxes may still need content-specific adjustment, especially with complex equations/mixed scripts. Collision checks are logical occupancy, not pixel-perfect font-ink analysis. Existing M1 animation and later audio-clock constraints remain unchanged.

## Backend teaching compiler subset (D28)

The live teaching action compiler uses the same canvas/bounds, groups, contained labels and connector metadata. It reuses Python command validation, data_bounds and the reducer; TypeScript layout helpers remain the frontend authority for diagnostics. The backend subset uses bounded collision-aware placement and straight connectors without moving existing objects. Shared fixtures in visual-compiled.json replay through the existing TypeScript inspector and renderer, covering graphs, workflows, geometry, plots and traversal state. See [teaching-actions.md](teaching-actions.md) for its private intent grammar and limits. Raw drawing commands are not silently repositioned.
