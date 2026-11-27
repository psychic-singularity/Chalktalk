# Current project progress

Last updated: 2026-11-28.

## Actual state

Latest authorized task: **lightweight diagram layout extension complete**. Existing drawing commands are preserved; M2 and later milestones remain unstarted. The development playground now has five additional Layout examples (flowchart, binary tree, array, geometric figure and neural network), live diagnostics and a bounds overlay.

Delivered painted bounds (including strokes/arrowheads), shape-aware overlap/containment checks, explicit intentional-overlap reasons, flat groups, horizontal/vertical placement, alignment, translation-to-fit, contained labels and labeled boundary arrows. Group movement emits ordinary move/update commands and refreshes registered connectors. Oversized/blocked layouts fail clearly. Text wrapping is shared with the renderer and measured approximately; no large graph framework or new dependency was introduced.

Optional `BoardDocument.layout` metadata is validated by Zod/Pydantic, preserved by snapshots and pruned on erase/clear in both reducers. Old snapshots and all 13 commands remain accepted. Group membership never automatically suppresses a collision. New shared metadata fixtures test valid/invalid references and deletion behavior in both languages. New placement/intersection algorithms run in TypeScript; Python validates intent but does not run the layout solver.

Verification for this extension:

- `npm test`: **81 passed** (28 layout cases plus the existing 53 tests).
- API `python -m pytest`: **46 passed** (7 shared metadata cases plus the existing 39 tests).
- `npm run test:e2e` on development port 3001: **10 passed**, including five layout families, bounds overlay/snapshot intent and a displaced label producing diagnostics.
- `npm run typecheck`, `npm run build`, `npm run lint`, `npm run format:check`: passed.
- API `ruff check .`, `ruff format --check .`, `python -m app.export_contracts --check`: passed; updated canonical board-document export contains optional layout metadata.
- Finished screenshots of all five layout examples inspected in Chromium; each reported “No unintended overlaps.” Images are ignored under `.cache/layout*.png`.

Guide: `docs/diagram-layout.md`. Architecture, README, roadmap and D18 explain the contracts and alternatives. No LLM/voice/session integration or deployment was performed. No unresolved blocker for this task remains. Limits: straight connectors only (blocked paths require repositioning/ports), flat disjoint groups, approximate text boxes and simple polygons; no general graph solver or automatic constraint maintenance on raw `move_object`. The exact next authorized milestone remains M2 when requested.

M1 follow-up: fixed example selection retaining the previously loaded JSON/diagram. Selecting Binary search or Simple neural network now replaces the editor, board, error and step state immediately. Load example still resets the selected scene for manual stepping. Added a browser regression for direct dropdown switching. Verified `npm run typecheck`, `npm run lint`, and `npm run test:e2e -- --grep whiteboard` against the development server on port 3001: all **6 focused browser tests passed**, including direct switching without clicking Load example. README and the command guide now describe this behavior. No later milestone work was added; the exact next task remains M2 when requested.

**M0 initialization and M1 Whiteboard Engine are complete and verified. M2–M9 have not started.** The M1 task was limited to the whiteboard; no LLM, voice, narration scheduler, session service, RAG or simulation integration was added.

M0 baseline remains: Next.js/TypeScript/Tailwind, FastAPI health, root environment configuration, CORS/proxy, locked dependencies and testing/lint/format infrastructure. M0 had 5 frontend, 8 backend and 2 browser tests passing; the M1 suite below includes those regression tests.

## M1 delivered

- All 13 requested commands: draw_rectangle, draw_circle, draw_line, draw_arrow, draw_polygon, write_text, write_equation, plot_function, highlight_object, move_object, update_object, erase_object, clear_board.
- Strict Zod command/object/document schemas and inferred TypeScript discriminated unions; matching canonical Pydantic models and exported versioned JSON Schemas.
- Pure immutable/atomic reducers in TypeScript and Python, stable explicit/generated IDs, object/board revisions, same-kind updates, reference checks, idempotent command IDs, tombstones, ownership-aware clear and bounded state.
- Isolated Zustand board factories; validated command execution, error state, compact JSON serialization and atomic restoration. Snapshot restore retains IDs/revisions/journal and does not replay creation animation.
- Responsive 1200×800 SVG renderer, cursor-centered wheel zoom, toolbar/keyboard zoom, drag/keyboard pan and view reset; viewport transforms do not mutate geometry.
- Progressive SVG strokes and text/equation reveals, duration controls, zero-duration and reduced-motion support.
- KaTeX 0.19.1 in controlled foreignObject with trust disabled, macro/brace limits and safe fallback; bundled Noto Sans/Devanagari 5.3.0.
- Restricted arithmetic parser/evaluator and deterministic 241-point graph sampling in both languages. No eval, arbitrary functions, property access or generated executable code.
- Development-only `/dev/whiteboard` with editable predefined JSON, Run/Step, snapshot editors and three curated diagrams: Pythagorean theorem, binary search, neural network.
- Reusable blank interactive board on the classroom page. Playground server-gated to 404 in production.
- Shared valid/invalid and replay fixtures, reviewed golden snapshots, unit/browser tests, command guide in `docs/whiteboard.md`, and updated architecture/decisions/readme/roadmap.

## Verification evidence — M1

Environment: Windows, Node 22.20.0/npm 10.9.3, Python 3.12.13, existing locked uv environment. No provider credentials or calls required.

| Check                                             | Result                                                                                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `npm run typecheck`                               | Pass, strict TypeScript no-emit                                                                                                                                                |
| `npm test`                                        | Pass: **53 tests**, including 48 M1 cases and 5 health regressions                                                                                                             |
| API `python -m pytest`                            | Pass: **39 tests**, including 31 M1 cases and 8 health regressions                                                                                                             |
| `npm run test:e2e` against development            | Pass: **7 tests**, covering diagrams, animation progress/reduced motion, ID mutations, invalid input, snapshot restore, pan/zoom/responsiveness, health and route availability |
| `npm run build`                                   | Pass, optimized production build including reusable classroom board                                                                                                            |
| Production browser checks with `E2E_PRODUCTION=1` | Pass: **3 tests**; **4 playground-only tests intentionally skipped**, route verified 404                                                                                       |
| API `python -m app.export_contracts --check`      | Pass: health, drawing-command and board-document exports match Pydantic                                                                                                        |
| API `ruff check .` and `ruff format --check .`    | Pass                                                                                                                                                                           |
| `npm run lint`, `npm run format:check`            | Pass                                                                                                                                                                           |

Backend checks use `apps/api/.venv/Scripts/python.exe` and `ruff.exe` from `apps/api`; equivalent locked uv commands remain in README. Browser checks use the workspace-local Chromium download, `PLAYWRIGHT_BROWSERS_PATH=.cache/playwright`, and `E2E_BASE_URL` to avoid occupied default ports.

Manual visual evidence: full completed screenshots of all three diagrams were inspected (geometry, labels, equation, graph and highlighting). A Devanagari text label was rendered and the bundled font verified available in Chromium. Screenshots are ignored under `.cache/m1-*.png`.

Verification fixes: internal navigation switched to Next Link for lint compliance; playground controls/editors are disabled until hydration to prevent early edits mixing with server-rendered textarea content; browser assertions scope out Next's route-announcer alert and parse CSS stroke offsets correctly. Invalid/nonfinite arithmetic intermediates propagate consistently as gaps in both implementations.

All M1 acceptance criteria have evidence above. No unresolved M1 blocker remains. No git repository was present, so git diff/status was unavailable; no commits were made.

## Milestone status

| Milestone                 | Status      | Next dependency                                                   |
| ------------------------- | ----------- | ----------------------------------------------------------------- |
| M0 Initialization         | Complete    | M0 regression checks remain passing                               |
| M1 Whiteboard             | Complete    | Engine/command documentation in docs/whiteboard.md                |
| M2 Teaching engine        | Not started | Explicit request; use M1 contracts; Gemini access for live checks |
| M3 Voice                  | Not started | Sarvam/ElevenLabs models, codec and alignment evidence            |
| M4 Synchronization        | Not started | Audio-driven scheduling and animation adaptation                  |
| M5 Interruptions/sessions | Not started | Authoritative session state and applied-prefix reconciliation     |
| M6 PDF RAG                | Not started | Embeddings and Qdrant                                             |
| M7 Simulations            | Not started | Registered deterministic simulations and session mutation rules   |
| M8 Student interaction    | Not started | Pointer/freehand capture, selection and feedback                  |
| M9 Polish/deployment      | Not started | Release scope and hosting/access decisions                        |

## Current limits and unresolved future decisions

- Board state is local and manually serializable; no persistence/session endpoints or server reconciliation exist yet.
- Snapshots validate schema/invariants, not authenticity; M5 supplies authority and cancellation.
- Stroke/reveal animations are cosmetic. M4 must make progress follow audio time and M5 must stop pending work.
- Function grammar/sample count are bounded; steep/discontinuous graphs are approximate and large exponents/invalid math produce gaps.
- Text layout uses approximate wrapping and explicit clipping boxes. LaTeX is a small safe subset with visible fallback for unsupported syntax; general TeX/layout is not promised.
- Browser evidence is Chromium; other-browser foreignObject/font/animation behavior remains untested.
- No student drawing tools, selection handles, simulations, live providers, speech alignment, PDF ingestion or deployment are implemented.

Provider models/voices, mixed-script speech alignment, audio duration probe, embeddings, spending cap, student-work vision strategy and hosting remain open in `DECISIONS.md`. The M1 user request explicitly expanded the initial grammar and expression/animation scope; D16–D17 record those choices.

## Exact next task

**When explicitly requested to implement M2, build the Gemini/fixture short-segment planning adapter and bounded turn coordinator, reusing M1 DrawingCommand/BoardDocument schemas. Validate object references and planned sequences against projected board state; add the minimum planned text/session/turn status API foundation and provider failure handling.** Do not add STT/TTS, audio synchronization or interruption/session reconciliation from later milestones.

## Local review

The existing development server uses port **3001**, API health is on **8000**, and the M1 production smoke server uses **3002**. Review the playground at `http://127.0.0.1:3001/dev/whiteboard`; production `http://127.0.0.1:3002/dev/whiteboard` is intentionally 404. Processes may need restarting in a later session; use README commands rather than assuming these ports remain active.

## Future updates

Record requested milestone, behavior delivered, commands/outcomes, manual evidence, limitations, decisions changed and one next task. Distinguish implemented, tested and demonstrated work.
