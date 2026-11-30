# Whiteboard engine (M1)

The engine is local and provider-free. It implements structured commands and deterministic SVG rendering, not a teaching/session API. The classroom at `/` mounts a blank board. Run the **development server** and open `/dev/whiteboard` for predefined Pythagorean theorem, binary search and neural-network JSON examples. Changing the dropdown immediately replaces the diagram and editor; Load example resets that scene for stepping. The playground returns **404 in production**.

## Public boundaries

Optional `semantic` metadata carries a human label, role and bounded object relationships through existing create/update commands and snapshots. Legacy input remains valid. See ARCHITECTURE.md for the readiness contract. M2 now supplies bounded text reference resolution for existing objects; general multilingual/voice-command resolution remains unimplemented.

The optional layout extension is documented in [diagram-layout.md](diagram-layout.md): painted bounds, collision diagnostics, flat groups, row/column/alignment helpers and labeled connectors. It compiles to the existing drawing commands and introduces no graph-layout dependency.

- `apps/web/src/features/board/schema.ts`: strict Zod schemas and inferred discriminated TypeScript unions (`DrawingCommand`, `BoardData`, `BoardObject`, `BoardDocument`).
- `reducer.ts`: pure atomic command execution; deterministic updates, references, revisions and replay.
- `store.ts`: `createBoardStore()` returns an isolated Zustand vanilla store. Call `store.getState().execute(commands)`, `serialize()`, or `restore(json)`. Never write unvalidated data using Zustand's low-level `setState`.
- `whiteboard.tsx` and `object-view.tsx`: responsive viewport, SVG primitives and safe KaTeX rendering.
- `expression.ts`: bounded parser, evaluator and graph sampler; `equation.ts`: equation policy and guarded KaTeX output.
- `apps/api/app/schemas/board.py` and `app/board/`: canonical Pydantic models and Python reference reducer/parser for later authoritative replay. No board HTTP endpoint exists yet.
- `contracts/drawing-command.v1.schema.json`, `contracts/board-document.v1.schema.json`: exported canonical structural schemas. Runtime refinements enforce geometry, grammar and state invariants beyond JSON Schema.
- `fixtures/board`: shared examples, invalid commands, lifecycle and expected replay snapshots. Both languages validate/replay the same fixtures. Health retains its existing structural-schema comparison; board unions use behavioral fixtures and canonical export checks.

## Command format

Commands are a JSON array of 1–200 strict objects. Every command requires a unique `commandId` and a discriminant `type`. Unknown fields fail validation. IDs match `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`. Explicit readable IDs make examples easy to reference; omitting a create's `id` generates a UUID, returned in the successful execution result's `createdIds`.

```json
[
  {
    "type": "draw_rectangle",
    "commandId": "create-box",
    "id": "box",
    "data": {
      "kind": "rectangle",
      "x": 100,
      "y": 100,
      "width": 300,
      "height": 180
    },
    "durationMs": 900
  },
  {
    "type": "highlight_object",
    "commandId": "focus-box",
    "objectId": "box",
    "active": true
  },
  {
    "type": "move_object",
    "commandId": "move-box",
    "objectId": "box",
    "expectedRevision": 2,
    "x": 300,
    "y": 200
  }
]
```

Create commands accept optional/null `id`, `style`, `author`, `sourceTurnId`, `durationMs`, and `semantic`. Defaults: generated UUID, ink/no-fill/width 3, tutor, null, 700 ms, no semantic metadata. Styles are complete objects: `stroke` is `ink|blue|red|green|purple|amber`, `fill` adds `none`, and `strokeWidth` is `2|3|4|6`. They are palette tokens, not arbitrary CSS.

| Type                      | Payload                                                                                                                                                                   |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `draw_rectangle`          | `data: {kind: "rectangle", x, y, width, height}`                                                                                                                          |
| `draw_circle`             | `data: {kind: "circle", x, y, radius}`; x/y are center                                                                                                                    |
| `draw_line`, `draw_arrow` | `data: {kind: "line"                                                                                                                                                      | "arrow", x1, y1, x2, y2}` with matching kind  |
| `draw_polygon`            | `data: {kind: "polygon", points: [{x,y}, ...]}`; 3–64 points                                                                                                              |
| `write_text`              | `data: {kind: "text", x, y, width, height, text, fontSize}`                                                                                                               |
| `write_equation`          | `data: {kind: "equation", x, y, width, height, latex, fontSize}`                                                                                                          |
| `plot_function`           | `data: {kind: "function", x, y, width, height, expression, xMin, xMax, yMin, yMax}`                                                                                       |
| `highlight_object`        | `objectId`, `active`; persistent until explicitly changed                                                                                                                 |
| `move_object`             | `objectId`, `x`, `y`; new **top-left bounding-box** position, including for circles/lines/polygons                                                                        |
| `update_object`           | `objectId`, at least one complete `data`/`style` replacement or explicit `semantic` value; omission preserves meaning, null clears it; cannot change identity/kind/author |
| `erase_object`            | `objectId`; removes object and reserves its ID as a tombstone                                                                                                             |
| `clear_board`             | `scope: "tutor"                                                                                                                                                           | "all"`; tutor clear preserves student objects |

All ID mutations accept optional/null `expectedRevision` for optimistic conflict detection. Creates start at object revision 1; highlight/move/update increment it. Every new accepted command increments board revision, including an erase or empty clear. Repeating identical command content under the same `commandId` is a no-op; conflicting ID reuse fails. Deleted IDs cannot be reused within a board's lifetime. Tutor mutation commands cannot modify/delete student objects; highlight is allowed. Explicit all-board clear is reserved for direct controls/future authorization, not autonomous tutor generation.

A failed batch leaves objects, revisions and tombstones unchanged and returns `{ok:false,error}`. A successful batch returns `{ok:true,document,createdIds,animations}`. Errors are displayed by the playground; malformed JSON is caught before execution. New example loading intentionally starts a new local board lifetime.

## Coordinates and bounds

- Logical board: 1200 × 800. All values must be finite; complete object bounds must fit. Stroke/highlight decoration may extend slightly outside object geometry.
- Positive widths/heights; circle radius at most 400. Text/equation font sizes: 20/28/36/48.
- Plain text ≤500 UTF-16 units, LaTeX ≤1,000. Text wraps approximately by glyph count and clips to its supplied box; tune boxes for the chosen content. Noto Sans/Devanagari and KaTeX fonts are bundled locally.
- Pan/zoom only changes `viewBox`, never stored object coordinates. Zoom range 50–400%, centered at the cursor or viewport center. Drag, wheel, toolbar and keyboard controls are supported. General object dragging/edit handles and freehand input are later work; mutation is through commands.

## Restricted math and equation safety

Expressions use numbers, `x`, `pi`, `e`, `+ - * / ^`, parentheses, and single-argument `sin`, `cos`, `tan`, `abs`, `sqrt`, `log` (natural log), `exp`. Explicit multiplication is required. Power is right-associative and binds more tightly than unary minus. No properties, arrays, statements, assignment, arbitrary functions, implicit multiplication or code generation are permitted. No `eval`/`Function` is used.

Limits: 200 source characters, 100 tokens, 20 parse levels, constants ≤1,000,000, exponent magnitude ≤16 during evaluation. Plot ranges are increasing and within −1,000…1,000. Sampling uses 241 equally spaced x positions; invalid/nonfinite/out-of-range results and large jumps split the curve into runs. This is a bounded visualization sampler, not a symbolic algebra solver or exact discontinuity detector.

Equations permit only the small macro list in `equation.ts`/`board.py`, balanced braces up to depth 20, and bounded input. Resource/HTML/macro-definition commands are rejected. KaTeX runs with `trust:false`, `strict:"error"`, `maxExpand:100`, `maxSize:10`. Only KaTeX's generated markup is inserted inside a controlled SVG `foreignObject`; raw command text never becomes HTML/SVG. Unsupported KaTeX syntax displays “Equation unavailable” instead of injecting error HTML or crashing. The shared lexical policy is not a complete TeX parser.

## Animations and serialization

New geometry uses normalized SVG `pathLength=1` and CSS stroke-dashoffset animation. Text/equations use a reveal animation. `durationMs` is optional, 0–4,000; zero disables it. Reduced-motion preference disables animation. Updates keep stable React keys; pan/zoom do not replay drawings. Restoring a snapshot disables creation animations.

These are **M1 cosmetic animations**, independent of lesson timing. M4 now supplies separate media-clock progress for synchronized classroom strokes and snapshot seeking; cosmetic M1/playground animation tests alone do not establish audio synchronization. Server applied-prefix interruption reconciliation remains M5.

`serialize()` returns compact JSON with version `1.0`, board revision, ordered objects, tombstones, and the applied command journal. The journal stores structured commands, so identity checks survive serialization without cross-language string/float-format dependence. `restore()` validates the entire document atomically. Snapshots exclude animations, viewport and UI errors. Limits: 200 active objects, 1,000 tombstones, 2,000 journal entries and 1 MiB UTF-8; reset/start a new board when limits are reached. Snapshots validate shape and invariants, not authenticity. M5 will provide authoritative session reconciliation; no server persistence exists in M1.

## Extending and verifying

For a new primitive: add the Pydantic model and Zod data/command variants; extend `dataBounds`, movement, the exhaustive renderer and Python reducer; export schemas; add valid/invalid fixtures and reviewed replay snapshots; run all checks. Mutation-only commands need schema/reducer handling but no new SVG kind. Exhaustive switches make missing handlers a type error.

Use README verification commands. Browser tests default to a dev server on port 3000. Set `E2E_BASE_URL` for another port. When testing `npm start`, set `E2E_PRODUCTION=1`: classroom/gating tests run, while playground-only tests are intentionally skipped. Test artifacts and screenshots belong in ignored `.cache`/`test-results`, not fixtures.
