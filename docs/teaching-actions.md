# Generic teaching-action compiler

This is a provider-only M2 teaching format. The selected OpenRouter adapter generates semantic actions. The browser still receives the existing `SegmentPlan` and `DrawingCommand` schemas. Gemini's explicit legacy adapter and fixture lessons remain compatible.

The compiler contains no question/topic routing. Graphs, workflows, geometric figures, equations and plots use the same actions, key registry and canonical renderer. BFS and DFS are selected algorithm parameters over supplied graph data, not special-cased questions.

## Semantic graph mode (D31)

For BFS/DFS capability requests, the provider emits one backend-only `graph` definition with graphId, nodes (id/label), edges (id/source/target), directed, startNodeId, strategy and layered/grid preference. Intro graphs are limited to 3-5 reachable vertices and 2-6 unique edges. It emits `visualActions: []`; the semantic compiler plans and validates the whole graph through the existing action engine before delivery. Later graph fields are null and the compiler advances one deterministic frame. The same binding registry owns persistent node/edge/state IDs; no new renderer or browser graph contract exists.

The narrator receives a prospective `summary.semanticGraph.nextFrame`; the committed board is still authoritative. Frontier arrays are next-to-process-first, including DFS. Current narration sometimes interprets that order incorrectly; successful rendering is not proof of correct teaching. Local model selection and verification scope are in [PROGRESS.md](../PROGRESS.md).

The lower-level actions below remain available for legacy/non-graph paths. Compiler-valid examples need not satisfy every stricter native-provider request projection (such as prefixes for new generated keys).

## Actions

M3.1 stabilization: the OpenRouter planning prompt includes a compact two-segment generic array example. Each value has a stable `ensure_node` box with `role: array_cell`, aligned by logical row/column. Short cell labels carry pointer/range markers; the next segment changes those labels and highlights using the same keys, leaving excluded cells visible. Explanations stay in narration rather than separate instruction cards. Placement remains creation-only; no pointer movement action or array schema was added.

`no_teaching_progress` at `visualActions` means the compiled batch has no operations, the concept was already introduced and continuation is `continue`. Identical ensures and unchanged highlights are deliberate no-ops. Repair now explicitly compares proposed actions against the existing catalog/content, board highlight state and delivered concepts/objectives. It requests a real narrated change, a focused check/completion, or a genuine new narration-only clarification using the already-supported empty actions/null teaching path. Renaming concepts or toggling highlights to evade validation is prohibited. The validator and one-repair limit are unchanged; this prompt improvement does not guarantee live teaching quality.

| Action            | Model supplies                                            | Backend owns                                                                                 |
| ----------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `ensure_node`     | key, label, optional shape/role/logical placement         | Stable primary/label IDs, bounded geometry, containment/group metadata                       |
| `ensure_text`     | key, short text                                           | Existing-text update or one safe new text object                                             |
| `ensure_equation` | key, LaTeX                                                | Canonical equation validation, placement and stable updates                                  |
| `ensure_plot`     | key, bounded expression and axis ranges                   | Existing arithmetic parser, plot rectangle and stable updates                                |
| `connect`         | key, fromKey, toKey, direction                            | Endpoint geometry, obstruction checks, relationships and connector metadata                  |
| `highlight`       | catalog key, active                                       | Resolution to an existing object; no identity guessing                                       |
| `traverse_graph`  | key, startKey, breadth_first/depth_first, zero-based step | Computed reachable-node order, frontier/visited facts, state text and current-node highlight |

```json
{
  "narration": "The arrow shows how the two ideas relate.",
  "visualActions": [
    { "action": "ensure_node", "key": "cause", "label": "Cause" },
    {
      "action": "ensure_node",
      "key": "effect",
      "label": "Effect",
      "placement": { "row": 1, "column": 1 }
    },
    {
      "action": "connect",
      "key": "causal-link",
      "fromKey": "cause",
      "toKey": "effect"
    }
  ],
  "teaching": {
    "conceptId": "causal_relation",
    "prerequisiteConceptIds": [],
    "visualPurpose": "Let's connect these ideas so the direction is visible."
  },
  "continuation": "continue"
}
```

The model supplies a spoken visual reason once. The adapter includes it in narration and creates a matching batch cue. `continuation` is the single control value: continue, complete or awaiting_answer. The backend derives `isFinal`; awaiting_answer still requires a nonempty check. Server-generated lesson/turn/segment IDs remain unchanged.

Connection reuse (D29): `{"action":"connect","key":"causal-link"}` reuses/highlights an existing edge. Omitted fromKey/toKey/directed values inherit its recorded identity. A new edge must supply both endpoint keys; omitted direction defaults to true. Undirected A-B and B-A are equivalent for reuse; directed reversal or explicit direction changes remain conflicts. Reuse preserves the original geometry and endpoint order.

## Identity and transaction rules

Explicit placement is a constraint, not an allocator hint: a blocked slot still rejects without relocation. Columns 0–4 permit five 180×96 cells per logical row (224 horizontal / 128 vertical pitch). Longer rows must wrap using distinct row/column pairs or use a smaller example. Placement failures now name the requested slot, object dimensions and up to six currently safe logical slots, accounting for earlier candidate actions. Repair can correct the layout without falsely assuming the whole canvas is full. The rejected candidate remains uncommitted and all collision checks remain unchanged.

- Keys are case-sensitive lesson-scoped identifiers. Repeat an ensure with the same key to reuse its IDs. Text, equation, plot and node-label content updates use normal `update_object`; unchanged content needs no recreate. Unchanged ensures are no-ops; use highlight explicitly for emphasis. New objects and edges are not highlighted automatically.
- Kind and node shape cannot change under a key. Connection endpoints/direction cannot change under an edge key. Placement is creation-only: existing objects never move because a repeated ensure suggests another position.
- Identical display labels under distinct keys are distinct declared objects. No label-only deduplication or fuzzy key merging guesses identity. Unknown references fail with a focused repair instruction.
- The compact `summary.visualCatalog` contains committed keys, content, endpoint keys and delivered computation facts. Bindings from queued or failed segments are absent. Unregistered scene objects receive `existing_` reference keys; these are for highlighting, not adopting or overwriting student work. Full-length canonical IDs remain referenceable.
- The complete board snapshot goes to the local compiler as a separate backend argument, never as a model command journal. The model's visual context remains the committed scene. Earlier creates in the same atomic batch can be referenced; other unplayed segments cannot.
- Compilation runs against a private copy. Canonical schemas, reducer, teaching checks, ownership, source/evidence rules and layout metadata validate before publication. Create aliases become reserved session UUIDs through the existing preparation path. The corresponding key delta publishes with the turn but commits only after ordered segment delivery under the existing lock/epoch guards.
- Deleted keys cannot resurrect IDs. Expiry/failure leaves committed bindings unchanged. Request replay retains existing delivery idempotency. M5 now publishes interrupted-prefix bindings only when their complete primitive IDs and relevant updates belong to the applied prefix; unsafe/incomplete bindings are withheld. See [sessions](sessions.md).

## Layout and computation boundaries

The small backend placement policy follows the existing 1200x800 canvas, 24-unit margins, explicit contained labels, flat groups and boundary connectors described in [diagram-layout.md](diagram-layout.md). It reuses Python `data_bounds`, canonical command/data validators and the existing reducer. Frontend TypeScript layout helpers cannot be imported into Python; shared compiled fixtures run through the existing TypeScript layout inspector and SVG/KaTeX renderer to check the server subset. No second frontend layout engine or new renderer command exists.

New nodes can request logical rows 0-5 and columns 0-4. Automatic placement avoids occupied shapes, labels and wires; a small initial spread avoids putting every node in one line. Circle, triangle, right-triangle and diamond labels are limited to five characters; use a box or separate short text for longer labels. The compiler never repositions raw commands. Blocked straight connectors now try bounded orthogonal routing around fixed objects. Routes compile to existing line segments and a final arrow for a directed edge; all primitive IDs remain bound to the same semantic edge. The search/grid is capped at 50,000 points/states and a route at eight segments. Full scenes, unroutable obstacles and oversized batches still fail clearly. Existing node positions and validators are preserved.

Traversal uses ensured nodes and connections, sorted logical neighbor keys, directed/undirected edges and cycle-safe reachable-node visits. BFS and DFS produce deterministic traces for arbitrary supplied graphs. Repeating a step updates the same frontier/visited displays. A changed topology/start/strategy needs a new traversal key. These displays are not writable through `ensure_text` under the traversal key. Delivered facts are available to the next model segment. The generic low-level compiler does not prove freeform narration mathematically true or force the model to request every appropriate computation. The separate semantic BFS/DFS path above does advance its calculated frames automatically; narration correctness is still unproven.

## Verification and extension

`contracts/visual-actions.v1.schema.json` versions the private action grammar. Canonical browser teaching/board schemas are unchanged. `fixtures/visual-actions.json` contains authored graph, workflow, geometry, plot and traversal sequences; `visual-compiled.json` is the reviewed deterministic canonical output. Python tests prove identity reuse and delivery-only commit. TypeScript tests replay these commands, validate with Zod, check layout and render SVG/KaTeX.

To regenerate the authored compiled fixture intentionally from `apps/api`:

```powershell
$env:UPDATE_VISUAL_FIXTURES='1'
.\.venv\Scripts\python.exe -m pytest tests/test_visual_contract.py -q
Remove-Item Env:UPDATE_VISUAL_FIXTURES
```

Normal tests never rewrite fixtures. Add a new typed intent only when an existing primitive composition cannot express the request. Compile it to the established command grammar, add provider-independent failure/identity tests and a shared browser fixture. Do not add topic-name branches or execute model code. Model selection and multilingual/pedagogical quality still require live evaluation.

## D30 progression and label repairs

New generated keys use kind prefixes node_, text_, equation_, plot_, edge_ and traversal_. The private request grammar also accepts delivered legacy keys for their original kind. Existing connections can still use key-only connect for emphasis; repeated emphasis is a no-op when already active. Canonical legacy drawing payloads remain supported.

New traversals start at step zero; forward movement cannot skip states. summary.traversalPreviews and catalog.nextFacts are deterministic prospective calculations from the committed graph. They are not operations and do not imply playback or delivery. A traversal action reuses its state-label IDs and highlights only its current graph vertex.

Non-box labels have 68-by-36 text bounds, with a contained offset for right triangles; the canonical font size remains 20. Labels exceeding the wrapping height reject for bounded repair. SVG text uses two-pixel ink padding. Browser tests measure real Start/Visit/Queue glyph bounds, alongside cross-language layout/reducer fixtures. Arbitrary glyph widths, all fonts and all regional scripts are not exhaustively proven by the estimate.

Answer behavior is delivery-owned through pendingCheckId. The frontend sends intent=answer with the current check ID by default, or intent=question for a separate question. Other clients can explicitly use intent=auto. Omitting intent preserves the earlier API question behavior. Live answers must provide an evidence-linked assessment on the first segment; exact repeated checks reject with one repair. See D30 and PROGRESS for live limitations.
