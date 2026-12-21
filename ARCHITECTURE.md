# ChalkTalk AI — architecture and contracts

[![ChalkTalk runtime architecture showing browser playback, the Next.js proxy, FastAPI session state and teaching and speech providers](docs/architecture.svg)](docs/architecture.svg)

## M5 registered-prefix interruption and resume (D38)

The current runtime has explicit session/device states, scoped synthesis tokens and idempotent interruption/resume REST transactions. Microphone press stops/samples local media, settles due strokes atomically and cancels future work before network reconciliation. The server commits only the registered operation prefix, safe bindings and aligned heard text; checks/evidence from a partial step do not commit. Turn IDs/epochs/revisions, pending-question tombstones and scoped AbortControllers fence stale work. A dedicated resume action starts a new turn using the saved original lesson and preserved scene, including nested doubts. See [sessions](docs/sessions.md) for contracts, ownership and actual limits. Normal full-step delivery remains; older statements below that all prefix reconciliation is future M5 work are historical. Persistent/refresh recovery, continuous VAD and live-device quality are not introduced.

## Measured lesson pipeline responsiveness (D37)

The current player prepares one successor during actual current playback, using explicit private prospective board/binding context. Canonical history/evidence/coverage still change only on ordered delivery. Speech bytes/alignment can prefetch one ahead; future playback waits for acknowledgement and verifies its starting snapshot. Automatic first-segment speech is optional, with autoplay/text recovery. Question/delivery bundle responses remove sequential canonical GETs; preparingIndex drives bounded polling. Stop/scope changes cancel owned preparation while retaining capacity for uncancellable provider threads. See [pipeline performance](docs/pipeline-performance.md) and the current PROGRESS handoff for measured results, numeric telemetry, exact new REST contracts and regression evidence. This supersedes older delivery-only generation/TTS loading descriptions below; M5 partial-prefix reconciliation remains unimplemented.

## Implemented M4 synchronization (D36)

The executable contract is documented in [synchronization](docs/synchronization.md). Paired SegmentPlan/BoardDocument synthesis inputs produce additive timeline.v1 events with stable command/object IDs, operation order, aligned timestamps and bounded animation durations. Original TTS characters must match narration canonically; phrase matching handles repeated occurrences, punctuation and Unicode without timing guesses. Invalid operations fail before synthesis; unresolved alignment fails explicitly. Original and normalized alignment remain separate.

One media-clock scheduler drives an independent snapshot/reducer executor and SVG progress renderer. Pause/waiting freeze progress; seeking reconstructs the current segment deterministically. Stop freezes applied classroom preview and cancels future work. Server board/history/evidence still commit after ended through whole-step delivery. M5 prefix reconciliation remains unimplemented. Twenty foreground silent events pass the 150 ms dispatch gate. Live speech/semantic timing remains unverified. Older M3 boundaries and proposed M4/M5 sketches below are historical where they differ from D36: no eventSeq, automatic re-synthesis or new acknowledgement endpoint was added.

Updated: 2026-11-30. M0/M1 and semantic readiness are implemented. M2 text teaching and M3 speech input/timestamped segment TTS/sequential playback have mocked/fixture/browser evidence. Full live teaching/voice quality remains open. Earlier TTS probes failed; later user feedback reports working playback with one observed metadata rejection still undiagnosed. M4 precise whiteboard synchronization is implemented with synthetic acceptance; partial-prefix interruption and PDF retrieval remain future work. The user-selected stack supersedes the earlier React/Node/Canvas proposal.

The authoritative handoff in [PROGRESS.md](PROGRESS.md) records a fresh local `google/gemma-4-31b-it` selection with automatic upstream routing; it is not the older `:free` override and does not prove the running server's settings or live compatibility. Code/example defaults remain Nemotron/Fireworks. Historical Nemotron evidence must not be attributed to Gemma; M2 narration correctness remains open.

## Implemented M3 speech input and output (D33/D34)

M3 speech output is now implemented separately: `POST /api/voice/synthesize` accepts one bounded narration from the existing protocol and returns ElevenLabs MP3 plus original/normalized character alignment. A reusable memory-only TTS service owns credential handling, provider limits and optional opt-in LRU/TTL caching. `SpeechPlayer` and `LessonAudio` consume ready segments sequentially; the existing whole-step text-delivery boundary commits only after audio ends. M4 now adds aligned drawing previews; partial audio acknowledgements remain M5. See [voice output](docs/voice-output.md) and D34 for contracts, lifecycle, privacy and pending live acceptance. This supersedes older statements below that all tutor speech remains planned.

`POST /api/voice/transcribe` accepts up to 2 MiB of raw WebM/Ogg/MP4/WAV audio and an en/hi/hinglish query preference. The same-origin Next.js rewrite forwards it to FastAPI. FastAPI validates the container and sends a fixed HTTPS multipart request through the existing locked httpx2 transport to Sarvam Saaras v4 (explicit v3 option). Provider credentials remain server-only. Pydantic/Zod plus `voice.v1` and authored shared fixtures define the transcript envelope. Browser capture lasts at most 25 seconds; provider requests have concurrency/time bounds and sanitized errors. Audio stays in memory. See [voice input](docs/voice-input.md) for exact modes, limits, lifecycle and manual acceptance checks.

The transcript populates the existing editable question; Ask uses the existing session revision/check-answer flow. STT does not mutate server teaching state or add conversation history. Speech services remain separately labeled live when teaching is a fixture. Tutor speech/alignment/playback are implemented as above; M4 precise synchronization has synthetic acceptance; audio-prefix reconciliation remains planned. M3 as a whole is not accepted complete. No live recognition/synthesis quality claim follows from mocked/synthetic-device tests.

## Bounded semantic graphs (D31)

For BFS/DFS capability requests, OpenRouter supplies a graph definition (graph/node/edge IDs, labels, direction, start, strategy, layered/grid preference), never coordinates. services/semantic_graph.py compiles complete 3-5-node reachable examples through existing VisualActions, VisualCompiler, connector routing and canonical validation before any delivery. The existing lesson binding registry stores graph identity and stable primitive IDs; no parallel scene store is introduced. Subsequent segment frames come from graph_facts.py and are rendered incrementally. The narrator receives prospective semantic facts, while the committed board stays authoritative. Legacy/non-graph paths and browser drawing contracts remain unchanged. Geometry passing does not establish narration correctness; see current PROGRESS.

## Delivered check lifecycle (D30)

Record.pending_check is server-owned and exposed as additive nullable SessionView.pendingCheckId (legacy Zod payloads default to null). Only delivered checks become pending. A delivered answer consumes its target; a new delivered check supersedes it. Delivery, rather than generation, commits evidence. Failed work retains the pending check. Explicit question intent avoids answer routing; explicit auto/answer adopts the current pending check. Legacy requests omitting intent keep their previous question behavior, and explicit responseToMessageId remains supported for the current check.

The classroom derives its answer target from that server field and offers separate-question mode. Live answer preparation requires an evidence-linked LearnerUpdate in the first segment and rejects exact normalized repeated checks. These are provisional model assessments, not a mastery oracle. OpenRouter's private schema requires the assessment field for that segment. Its visual prompt avoids contradictory raw-command instructions; canonical fixture/Gemini payloads keep their existing path.

Calculated graph traversal previews/nextFacts come from committed bindings and are explicitly prospective, never rendered-state claims. Ensures are idempotent without blanket highlights. Traversal controls current-node focus and disallows skipped forward states. Compiler label boxes use the renderer's wrapping estimate; real browser ink-bound checks supplement that estimate.

## Generic teaching-action boundary (D28)

The selected live adapter now generates a provider-only VisualAction union: keyed ensures for nodes, text, equations and plots; connections; highlights; and graph-traversal steps. `services/visual_compiler.py` compiles to the unchanged DrawingCommand/SegmentPlan protocol and layout metadata, using the canonical validator/reducer path. It has no topic-name routing. Existing fixture and legacy Gemini plans remain compatible.

Record.visual_keys is a session-local lesson-scoped ID registry. Full committed snapshots reach the compiler as a backend-only argument; compact committed catalogs reach the model. PreparedSegment carries remapped binding deltas internally, outside wire messages. A ready segment does not commit them: ordered delivery commits board and bindings together under existing epoch guards. Deletes retain stale key identity; failed or unplayed work cannot reserve identities in the committed catalog. M3/M4 will need explicit partial-prefix binding reconciliation.

Repeated ensures reuse IDs/positions and update permitted content. Conflicting types/shapes/edge endpoints and missing/deleted keys fail safely. Distinct keys are distinct declared objects; labels alone never cause a merge. The backend owns geometry, finite collision-aware placement, contained labels/groups and straight connector ports. Shared authored compiled fixtures are validated by Python and the existing TypeScript layout/SVG/KaTeX code. The private action grammar is versioned in contracts/visual-actions.v1.schema.json; existing browser exports are unchanged.

Breadth-first/depth-first traversal computes queue/stack, reachable order and visited state from ensured graph data. The model can explain delivered facts from the catalog; it cannot set traversal text through an ordinary ensure on that key. Mathematical correctness of arbitrary narration and selection of the appropriate computation are separate quality gates. New provider plans use one continuation value; isFinal and matching batch cues are derived before all canonical checks. See docs/teaching-actions.md for action semantics, limits, extension rules and acceptance evidence.

The historical D25-D27 transport notes below describe retained safeguards; D28 supersedes raw DrawingCommand generation for the selected OpenRouter provider projection. It does not add infrastructure, audio or a renderer replacement.

D29 connection correction: key-only connect reuses an existing edge without restating endpoints/direction. Omitted fields inherit stored identity; new edges require endpoints and default to directed. Undirected reversal is equivalent and keeps the original ID/geometry; genuine endpoint or direction changes still reject. The relaxed private input grammar does not change canonical browser commands or migrate existing process memory.

## Live teaching provider (D25, 2026-11-29)

`TEACHING_PROVIDER=openrouter` is the default; `OPENROUTER_MODEL` defaults to `nvidia/nemotron-3.5-lightning` (explicit alternatives are configurable after D27) and `OPENROUTER_API_KEY` stays server-only. OpenRouter uses its chat-completions JSON Schema response format with required parameter support. The existing command union, teacher prompt, application/reducer validation, single repair, 25-second transport timeout, 256 KiB response cap and two retained worker slots are reused. D25 initially required repeated cue/intent fields and a complete format example; D26 below replaces manual cue duplication for the selected OpenRouter adapter. Optional reasoning is disabled after incomplete output was observed. No schema validation or reference safety checks are bypassed.

BFS follow-up (D26): OpenRouter's provider projection requires fresh create IDs/semantics and the current lesson identity. It generates one visual batch with one explicit spoken visual reason; the adapter adds that reason to narration when absent and compiles an exact batch cue before unchanged canonical validation. Explanation is bounded to 299 code points, keeping reason plus explanation within the 600-code-point wire limit. Existing explicit cues are validated as supplied. One repair receives the same rejected candidate as untrusted assistant-message data, with sanitized rule-specific feedback and unchanged committed context. Rejected output is never persisted/logged or returned to the browser. Routing is explicitly Fireworks-only with `require_parameters=true` and `allow_fallbacks=false`; model and wire contracts are unchanged. Rate limits and invalid continuations remain visible failures.

Explicit `TEACHING_PROVIDER=gemini` retains the existing adapter and requires its own key/model. There is no silent model, free-tier, provider or fixture fallback. The browser displays a provider-neutral Live label. These transport changes do not alter the wire protocol or board state authority. Historical Gemini-specific implementation notes below describe that retained adapter, not the selected default.

### D27 diagnostics and configurable selection

Defaults remain Nemotron 3.5 Lightning/Fireworks/reasoning disabled, but bounded OPENROUTER_MODEL, OPENROUTER_UPSTREAM and OPENROUTER_REASONING settings now allow explicit candidate selection. Upstream auto omits provider order; reasoning default omits that parameter. Parameter support and no-fallback behavior remain mandatory. Current root `.env` was not changed. Alternative candidates need live compatibility evidence.

The OpenRouter schema projection excludes invalid turn-state choices before generation: unsupported destructive actions, unavailable citations, unlinked/late learner updates, later lesson metadata and over-budget output. Models may omit expectedRevision or emit null; they do not own concurrency assertions. Server session revisions/epochs and the canonical reducer's explicit revision checks remain intact. Every received plan still validates; no invalid field is silently dropped.

Classified failures carry specific code/path/hint into the one repair. Safe stage/code/path/attempt logs exclude raw input; bounded schema issues include only canonical names and error types. Duplicate feedback points to an existing board object or earlier operation by context index. Final TeachingError.code preserves the classified code; wire fields stay unchanged. Internal programming errors and unknown validation failures stop distinctly without a speculative extra model call. Full live BFS quality remains unaccepted even though diagnostics and state-safety regressions pass.

## M2.1 teaching protocol and context

Visual-coherence extension (D24): optional `teaching` metadata records conceptId, prerequisiteConceptIds and an exact narration span `visualPurpose`. Gemini-generated visual segments must provide this intent and matching ordered cues. Short board labels, semantic object reuse and speech-friendly narration are checked by a small teaching policy above the unchanged drawing grammar; invalid references/actions still pass through the existing schema/reducer validation. One feedback-guided repair receives a sanitized code/path/hint. Legacy envelopes remain readable, while fixtures/local reference actions supply authored metadata explicitly.

`introducedConceptIds` and `teachingFocus` derive from acknowledged tutor coverage in the same lesson, separately from learner understanding. Canonical delivered coverage excludes queued operations. D37 additionally allows a pending prerequisite only inside explicit private prospective context for one successor. Five authored demo sequences provide next-step hints; other topics rely on model-declared prerequisites plus human review. No new curriculum store, agent orchestration or fine-tuning exists. `CompletedSegment` now carries optional lessonId/teaching metadata for continuity. See `docs/teaching-evaluation.md` for the eight-case fixture baseline/refinement comparison and the unverified live-quality boundary.

M2.1 extends the existing text slice below. `Lesson` contains lessonId, topic, learningObjectives and optional outline. `TextSegment` carries lessonId/turnId/segmentId/index and the reusable `SegmentPlan`: narration, operations using the existing DrawingCommand union, optional lesson metadata, cues, referencedObjectIds, sourceReferences, check, learnerUpdate, layout and continuation. `isFinal` remains backward compatible; continuation is continue/awaiting_answer/complete. Legacy envelopes still parse; the server fills identity and continuation, and supplies a whole-narration cue when legacy operations lack one. See `contracts/teaching-context.v1.schema.json`, the other teaching exports and matching Zod schemas.

A narration cue contains cueId, exact phrase, occurrence, start/end edge and ordered operationIndices. Application validation requires unique cue IDs and complete ordered operation coverage; the phrase must occur in narration. No cue contains guessed milliseconds. M3/M4 must compile these phrases against actual TTS alignment; M2.1 performs no audio scheduling.

`TeachingContext` projects only the committed rendered board (revision, ordered objects, geometry, meaning and layout), submitted/delivered conversation, acknowledged completed segments, lesson/topic/objectives/outline, current student message, self-reported proficiency, explanation language, English academic terminology, pace, concepts/misconceptions and optional provided excerpts. It omits queued operations, viewport/animations and the command journal. An explicit topic starts a new lesson; context-aware follow-ups retain lesson ID and scene. Limits remain 100 scene objects/100 KiB context, six recent turns, eight segments per turn and one unacknowledged segment.

Question accepts optional `topic`, `responseToMessageId` and up to five caller-provided document excerpts (documentId/page/chunkId/text, at most 2,000 characters each). Sources are turn-scoped. Generated sourceReferences must match provided triples; the transcript labels these “Provided source”, not independently verified documents. This is a protocol/context seam, not PDF parsing, upload or retrieval.

Preferences add self-reported proficiency (unspecified/beginner/intermediate/advanced) and academicTerminologyLanguage fixed to en. A broader learnerUpdate must answer a delivered check from the same lesson, cite the current student message and quote its actual answer. Suspected misconceptions need descriptions. Only the first segment may update evidence; delivery commits it once and marks general model assessments as provisional `model_hypothesis`. The exact-answer binary-tree rubric remains `scripted_rubric` and now draws a zero-child leaf counterexample. Neither source validation nor quote matching proves conceptual correctness; general model quality remains unverified. Tutor narration, silence and language proficiency are not concept evidence.

Fixture scenes for binary search, Pythagoras, TCP congestion and gradient descent are compiled through existing TypeScript layout helpers into `fixtures/teaching-scenes.json`. Reused object IDs support highlights, graph updates and movement; layout intent is remapped/validated and committed with the segment. Demo topic changes conservatively request a fresh session if their authored geometry would occupy the existing scene; they do not silently reposition current objects. Model geometry remains bounded raw commands, without automatic overlap repair. Preserve omitted command fields when serializing: expanding optional semantic defaults to null would wrongly clear meaning on an ordinary update.

Gemini receives a dedicated `system_instruction` and schema-constrained direct SegmentPlan output, including the reused drawing union. Validate output/cues/IDs/source/student evidence against application state and permit one repair. Completed model-output text is read from current Interactions steps or the retained earlier flat envelope; thoughts/tool steps and incomplete status are excluded. The legacy Gemini live test remains opt-in and was not rerun for D25; no Gemini account compatibility is claimed. See D23 for official provider references, tradeoffs and the live compatibility gate.

## Implemented M2 text slice

Canonical executable contracts: `app/schemas/teaching.py`, exported `contracts/{session,turn,segment-plan,teaching-context}.v1.schema.json`, frontend `features/session/schema.ts`, shared `fixtures/teaching.json` and `teaching-m21.json`. M2 uses flat SessionView (preferences, lesson, ID/epoch/revisions, activeTurnId, expiry/mode, board, messages and concepts) and TurnView (lesson/turn identity, mode/status, immutable TextSegments, acknowledgedIndex, hasMore/error). M2.1 expands SegmentPlan as described above. The richer audio sketches later in this document remain plans.

| Implemented route                           | Behavior                                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /api/v1/sessions`                     | UUID requestId plus language/pace/captions; defaults Hinglish/normal/true. Returns 201 SessionView.                                  |
| `GET /api/v1/sessions/{sid}`                | Canonical committed SessionView, no-store; polling does not extend expiry.                                                           |
| `PATCH /api/v1/sessions/{sid}`              | requestId/baseRevision plus complete preferences, idle turns only; returns SessionView.                                              |
| `POST /api/v1/sessions/{sid}/turns`         | requestId/baseRevision/question; reserves epoch/turn and returns 202 TurnView. Language comes from session preferences.              |
| `GET /api/v1/sessions/{sid}/turns/{tid}`    | TurnView; optional afterSegmentIndex (-1 default); does not generate future work.                                                    |
| `POST /api/v1/sessions/{sid}/text-delivery` | requestId/baseRevision/turnId/epoch/segmentIndex; commits the next whole text segment from the server manifest, returns SessionView. |

The coordinator retains one projected, unacknowledged segment. Only explicit text delivery commits operations and tutor/check text; it then generates the next segment. Final delivery releases the turn. This is a trusted UI display acknowledgement, not proof of comprehension. It intentionally does not implement M5 partial-audio reconciliation. IDs are reserved from local aliases before publication. Mutations are locked, deduplicated for identical UUID/body/operation and rejected on revision/epoch conflicts. Schema errors are sanitized 422; conflicts 409; unknown/expired scope 404; body excess 413; capacity 429 with Retry-After. Application errors contain `{error:{code,message,retryable}}`, without echoing submitted data; the installed FastAPI body limiter returns its framework 413 response. Later proposed error/request envelopes must be reconciled with these executable contracts.

Bounds/expiry and alternatives are in D22. A 30-second lifespan sweeper and read-time cleanup expire sessions after 60 minutes idle and pending turns after 240 seconds. Single process only. Captions now expose the current segment narration when enabled. Pace remains stored preference metadata; playback-rate/voice-command controls are not implemented. All delivered text stays visible. Reload/start-fresh creates a new session; refresh recovery/multitab/audio-prefix behavior belongs to M5.

Fixture topics: binary tree/search, Pythagoras, TCP congestion control and gradient descent, with authored English/Hindi/Hinglish narration. Semantic/role/label and associated-text matching extends the spatial/ordinal/tree resolver; ties, unknown targets and invalid hierarchies clarify. Broad live language interpretation and teaching quality remain unverified. Destructive provider operations are rejected. The deterministic rubric and broader evidence-gated provisional model updates are described above.

The explicit legacy Gemini adapter uses the structured SegmentPlan/command schema, dedicated system instruction, one repair, bounded context and existing timeouts/transport slots. At its original checkpoint both Gemini settings were absent; that historical observation is not a current credential audit. Mocked transport evidence does not verify live account/schema compatibility. There is no fallback to canned lessons after provider failure. See D22/D23 and the current PROGRESS handoff for evidence and remaining verification.

## Bharat / Inclusive Education refinement

The product prioritizes native-language conceptual understanding from English-medium resources. Preserve all working M0/M1/layout components and the chosen providers. Adaptive evidence/misconception tracking is core; Qdrant, authentication and persistent user databases are deferred. PDF grounding uses session-scoped memory for the MVP. Simulations are optional and advanced drawing assessment is deferred. The M2 text slice above supersedes text/session sketches below where they differ; audio/PDF contracts remain plans.

## Components and ownership

This ownership diagram includes planned scheduler, timeline/artifact, simulation and PDF components as well as implemented session/voice services. It is not an implementation inventory; current boundaries and files are listed in PROGRESS. OpenRouter is the default teaching adapter and Gemini is explicit legacy selection.

```text
Next.js browser
  Capture + transcript UI ── REST ── FastAPI routes
  Zustand session/player store        │
  Audio clock → scheduler             ├─ Session service + revision/epoch lock
       ↓                              ├─ Turn coordinator → Gemini planner
  board reducer → SVG + KaTeX          ├─ Sarvam transcription adapter
  simulation registry                 ├─ ElevenLabs audio/alignment adapter
                                      ├─ Alignment/timeline compiler
                                      ├─ Artifact store + bounded job registry
                                      └─ PyMuPDF → page chunks → session memory (M6)
```

| Module                 | Responsibility and boundary                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Next.js UI             | Session/question screens, recording gestures, transcript, board controls, progress and errors. Interactive board/audio are client components. No provider calls in the browser.      |
| Zustand store          | Session metadata, optimistic rendered board, active turn/epoch, playback cursor, controls, student selection. Do not duplicate derived object state in independent component stores. |
| SVG renderer           | Render validated object models; no raw SVG strings. Pure geometry and stable keyed nodes. KaTeX renders bounded equation content with trust disabled and error handling.             |
| Board reducer          | Ordered create/update/delete/clear/highlight operations, ID/tombstone rules, revision transitions, snapshots and replay. Shared fixtures align Python and TypeScript behavior.       |
| Audio player/scheduler | Active audio element, actual media clock, due-event dispatch, buffering, pause, late-frame catchup, interruption and teardown.                                                       |
| FastAPI routes         | Pydantic request validation, session scope, HTTP status mapping, bounded multipart uploads; no teaching logic.                                                                       |
| Session service        | Implemented M2 authoritative board, conversation, learner evidence, preferences, epoch and turn; per-session mutation lock.                                                          |
| Turn coordinator       | Generate short segments incrementally, enforce budgets, validate plans, synthesize audio, compile anchors; discard canceled/stale results.                                           |
| Provider adapters      | Translate internal contracts to Gemini, Sarvam and ElevenLabs; normalize errors, enforce timeouts, never leak SDK payloads to UI.                                                    |
| Timeline compiler      | Map narration anchors to returned character alignment and measured audio duration. No model-authored absolute timestamps.                                                            |
| Document service       | Bounded PDF parsing, page-aware chunks, indexing jobs, session/document-scoped retrieval and citations.                                                                              |
| Simulation registry    | Developer-authored deterministic simulation definitions and bounded parameters; no dynamic code execution.                                                                           |
| Student-work service   | Persist authored strokes, selected-object feedback context; deterministic checks where supported. Vision interpretation is an unresolved optional adapter.                           |

## Repository layout

M0 created this layout; M1 populated the frontend board module and backend board/schema modules. Other future feature directories remain placeholders. `app/config.py` loads root settings; `app/export_contracts.py` exports/checks health, drawing-command and board-document schemas. The reusable frontend renderer is mounted in the classroom; `/dev/whiteboard` is a development-only playground. See `docs/whiteboard.md` for the implemented contract.

```text
apps/web/                       # Next.js + TypeScript + Tailwind
  src/app/                      # Routes/layout
  src/components/               # Session, capture, transcript, controls
  src/features/board/            # SVG objects, reducer, KaTeX integration
  src/features/player/           # Audio and scheduling
  src/features/session/          # Zustand and reconciliation
  src/features/simulations/      # Allowlisted implementations
  src/lib/api/                   # REST client and Zod boundaries
apps/api/                       # FastAPI + Python
  app/main.py
  app/api/                      # Versioned HTTP routes
  app/schemas/                  # Canonical Pydantic models
  app/services/                 # Session, turn, alignment, document services
  app/providers/                # Gemini, Sarvam, ElevenLabs; embedding adapter only if later justified
  app/board/                    # Server reducer and safe graph sampling
  app/simulations/               # Parameter validation and reference calculations
  app/storage/                   # In-memory repositories and artifact paths
  tests/
contracts/                      # Exported JSON Schema + TS bindings/Zod schemas
fixtures/                       # Valid/invalid payloads, safe audio/PDF fixtures
tests/e2e/                      # Browser workflows
docs/                           # Later test reports and demo instructions
.data/                          # Ignored audio/uploads/runtime files
```

The Python backend owns canonical Pydantic contracts and exports versioned JSON Schema. M0 uses explicit Zod counterparts with structural JSON Schema comparison and shared valid/invalid fixtures for the health contract. Extend this parity mechanism as new contracts arrive; schema-code generation remains optional if future complexity justifies a verified tool. Do not assume arbitrary Pydantic schemas are supported by Gemini: use a smaller provider-facing schema, then enforce full application constraints after parsing. The frontend never imports Python models directly.

## State and identifiers

M2 sessions/turns/segments use opaque server-issued UUIDs; future documents will follow this convention. M1 board IDs are unique stable ASCII identifiers (1–64 characters), including explicit readable fixture IDs; omitted create IDs generate UUIDs. In M2, planner-local aliases must map to reserved IDs before publication, and references to existing objects must resolve to known IDs. M1 is local board state only; authoritative session reconciliation remains M5.

```ts
type LanguageMode = "en" | "hi" | "hinglish";
type Session = {
  id: string;
  epoch: number;
  boardRevision: number;
  activeTurnId: string | null;
  expiresAt: string;
  language: LanguageMode;
  pace: "slow" | "normal" | "fast"; // Planned preference
  captionsEnabled: boolean; // Planned; default true
  learnerRevision: number; // Planned adaptation concurrency, separate from board revision
};
type BoardSnapshot = BoardDocument; // M1 envelope includes version, revision, objects, tombstones, appliedCommands
type Message = {
  id: string;
  role: "student" | "tutor";
  turnId: string;
  text: string;
  delivery: "submitted" | "completed" | "interrupted";
};
```

Keep full messages for the retained session, but supply at most the last six turns plus a bounded deterministic summary to the planner. Limit prompt board context to 100 objects, 2,000 points per stroke and 100 KiB serialized content; never silently omit relevant selected objects. If the session exceeds limits, request a new board/session or explicit selection. Include only delivered tutor text in conversational context; at interruption include the aligned spoken prefix and an interruption marker. Generated but unheard text is not treated as delivered teaching.

## Implemented board protocol v1.0 (M1)

Canonical models are in `apps/api/app/schemas/board.py`; Zod counterparts and discriminated TypeScript unions are in `apps/web/src/features/board/schema.ts`. The detailed payload table, examples, limits and extension procedure are in [docs/whiteboard.md](docs/whiteboard.md). This first implemented contract supersedes the earlier unimplemented `opId/op:create/rect/ellipse/graph` sketch.

```ts
type BoardObject = {
  id: string;
  author: "tutor" | "student";
  sourceTurnId: string | null;
  revision: number;
  highlighted: boolean;
  style: { stroke: Color; fill: Color | "none"; strokeWidth: 2 | 3 | 4 | 6 };
  data: BoardData; // kind: rectangle|circle|line|arrow|polygon|text|equation|function
  semantic?: SemanticMetadata | null; // Implemented optional meaning, unchanged geometry
};
type BoardDocument = {
  protocolVersion: "1.0";
  revision: number;
  objects: BoardObject[]; // Creation order is z-order
  tombstones: string[];
  appliedCommands: DrawingCommand[];
  layout?: LayoutMetadata | null; // Optional groups, contained labels, connector references and explicit overlap intent
};
```

All drawing commands require `commandId` and a `type` discriminant. Creates accept optional `id` and matching kind-specific `data`. Supported commands: `draw_rectangle`, `draw_circle`, `draw_line`, `draw_arrow`, `draw_polygon`, `write_text`, `write_equation`, `plot_function`, `highlight_object`, `move_object`, `update_object`, `erase_object`, `clear_board`. Mutations use `objectId` and optional `expectedRevision`; move targets the top-left of the object bounds. Update supplies complete same-kind data and/or a complete style; identity and ownership are immutable. Clear explicitly selects `scope:"tutor"|"all"`.

Novel commands advance board revision once; creations start at object revision 1; modifications increment object revision. Repeating an identical command ID/content is idempotent; conflicting reuse fails. Erase/clear preserve tombstones, so deleted IDs cannot be reused. Missing references and stale revisions reject the entire batch without changing state. Tutor clear preserves student objects, and tutor mutations cannot modify/delete student work. Full clear is a direct-control/future authorization action. Student input itself remains M8.

The local Zustand factory provides isolated boards, validated atomic execution, compact JSON serialization and atomic restore. Snapshot state includes the applied command journal, IDs and revisions, excluding viewport, animation and UI errors. Limits are 200 active objects, 1,000 tombstones, 2,000 journal entries, 200 commands per batch and 1 MiB UTF-8 per snapshot. Canonical exports are checked in Python; shared valid/invalid and replay fixtures check Python/TypeScript behavior. They do not prove every possible semantic input equivalent. Snapshot validation is not authentication.

SVG uses a 1200 × 800 logical viewport, fixed aspect ratio, cursor-centered zoom from 50–400%, drag/keyboard pan and reset controls. Geometry stays unchanged during viewport transformations. Plain text is escaped, approximately wrapped and clipped to supplied boxes. Bundled Noto Sans/Devanagari fonts cover the demo scripts. KaTeX 0.19.1 renders bounded allowlisted LaTeX inside a controlled foreignObject with trust disabled; malformed syntax has a plain-text fallback. No raw model markup, arbitrary SVG paths or resource URLs are accepted.

The M1 user request expands plotting from the proposed linear/quadratic registry to a restricted arithmetic parser. It supports numbers, x/pi/e, + - * / ^, parentheses and seven allowlisted single-argument math functions. Source, token, depth, exponent and sample budgets are bounded. Python and TypeScript implement the same grammar and sampling rules. Invalid/nonfinite samples and large discontinuity jumps split paths. No eval, code compilation or general expression language is used.

New objects use progressive SVG stroke/reveal animations with optional 0–4,000 ms durations (700 ms default); reduced-motion skips them. Restored objects do not replay animations. These are cosmetic M1 animations; M4 now drives synchronized drawing timing/progress from audio; M5 applied-prefix reconciliation remains planned. There is no narration scheduler or session authority in M1.

M2 validates projected board operations before publication and commits only acknowledged text segments. Future audio replay must commit only applied event prefixes. Audio routes and media scheduling are now implemented as described in D34/D36/D37; document routes and partial-prefix server reconciliation remain planned.

### Lightweight layout extension

The M1 layout extension in [docs/diagram-layout.md](docs/diagram-layout.md) adds deterministic painted bounds, shape/segment collision diagnostics, explicit contained-label/overlap relationships, flat groups, horizontal/vertical spacing, alignment, canvas fitting and labeled straight connectors. It compiles plans into existing move/update/create commands; it does not replace the renderer or add a graph framework. Group membership alone never suppresses collision errors. Layout helpers keep geometry within margins or fail clearly; raw drawing commands remain unchanged and diagnostics are advisory.

Optional layout metadata survives snapshots and is validated/pruned by Pydantic and Zod. Existing snapshots without it remain valid. Metadata changes do not advance drawing revisions; geometry changes still use the command journal. Python preserves intent but does not currently run the TypeScript placement/intersection algorithms. The development playground includes five layout examples, a bounds overlay and live diagnostics. No live teaching/provider/session behavior is introduced.

### Semantic readiness — implemented minimal extension

The existing model already had stable IDs, geometry/creation order, object and board revisions, sourceTurnId, tombstones, layout groups/labels/connectors and full JSON snapshots. It lacked an object's semantic label/role. Reuse those capabilities; do not add a second board or semantic database.

```ts
type SemanticMetadata = {
  label: string; // Trimmed human label; 1–160 Unicode code points; Hindi/English allowed
  role: string; // 1–48 character lowercase ASCII slug, e.g. tree_node, equation, subtree_root
  relationships?: {
    type:
      | "parent_of"
      | "child_of"
      | "part_of"
      | "labels"
      | "connects_to"
      | "explains";
    targetId: string;
  }[]; // At most 16, unique (type,targetId) pairs
};
```

Optional/null `semantic` is accepted on existing create commands, BoardObject and `update_object`. When supplied, label and role are required. Metadata-only update uses the same object ID/revision path; omitting semantic preserves it, and explicit null clears it. No new drawing command or renderer was introduced. Moving/updating style or geometry preserves meaning. Existing fixtures/snapshots without metadata remain valid. Strict older consumers must adopt the updated schemas to read new optional fields.

Relationships reference different active object IDs, not layout group IDs or tombstones. Unknown/self/duplicate relationships fail validation atomically. Create all target objects before adding forward relationships through update commands; generic per-command reference validation was not rewritten. On erase/clear, prune links to removed targets and increment each affected surviving object's revision once for that command; board revision advances once. Geometry, identity and original source attribution remain unchanged. Pruning is derived integrity cleanup, never silent repair of invalid newly supplied references.

Both reducers and snapshots preserve the same metadata, with shared fixtures/tests. No new agent-context serializer was needed: the existing full document already serializes geometry, semantics and layout. M2 projects bounded ordered objects with IDs, semantics, geometry and source/revision, excluding UI animation/viewport and command journals. The reference resolver uses explicit semantic topology; richer layout-topology planning remains a later extension. Deletion batches must simulate derived survivor-revision changes before assigning later expectedRevision values; do not reuse stale pre-batch object revisions.

Implemented M2 teaching validation requires meaningful annotations on relevant newly created tutor objects. Legacy missing metadata is not invented automatically; text/LaTeX/kind may be explicitly marked as fallback context. Semantic metadata is descriptive, not executable instructions, a truth guarantee or proof that a relationship graph is a valid tree. M2 reference resolution checks hierarchy, cycles and ambiguity before traversal/deletion.

### Semantic reference resolution — bounded text implemented at M2; voice planned

Do not implement voice or natural-language matching in the renderer.

- “Left node”: filter relevant semantic roles, compare logical centers within the stated group/board context, then resolve a unique stable ID. Pan/zoom does not change logical meaning. Clarify ties or missing context.
- “Second equation”: filter equations using role/kind with explicit fallback and use stable creation order, not array order from an arbitrary LLM response. Updates preserve creation order.
- “Right subtree”: identify the intended root using labels/geometry and parent_of/child_of relationships, then enumerate a bounded active-ID descendant set. Validate hierarchy/cycles, ambiguity and ownership before emitting individual existing erase commands. Flat layout groups alone do not establish a subtree.

M3 converts transcription into validated intent candidates; M5 executes interruption-sensitive actions under turn/epoch/revision rules. An unambiguous explicit remove request can execute after validation; ambiguity requires clarification. No fuzzy destructive action or arbitrary command execution.

### Adaptive session and bilingual/accessibility contracts — planned core

M2 starts the in-memory session foundation; M5 completes audio interruption/reconciliation. Store a bounded concept map (proposed maximum 20 concepts) alongside delivered conversation and board state:

```ts
type ConceptState = {
  conceptId: string;
  understanding: "unknown" | "developing" | "demonstrated";
  weakConcept: boolean;
  evidenceMessageIds: string[];
  suspectedMisconceptions: {
    id: string;
    description: string;
    status: "suspected" | "addressed" | "dismissed";
    evidenceMessageIds: string[];
  }[];
};
```

This richer schema remains proposed. Implemented M2 Concept uses one bounded misconception status per concept and evidenceMessageIds; see the text slice above. Server-validated learner updates must cite existing student/check evidence. Tutor narration, silence, English fluency and language preference do not prove understanding or misconception. A wrong answer yields a hypothesis and targeted check; later reasoning can revise it. Apply updates idempotently under a learner revision and current turn/epoch, separate from board revision. No cross-session learner profile or permanent ability label is stored.

Planner context includes language preference, academic terminology glossary, delivered evidence, current board and remaining segment budget. Hindi/Hinglish explanations retain English academic terms (for example velocity/वेग). Generate the next short segment using current evidence, not all detailed lesson instructions upfront.

Planned accessibility preferences: language, captions enabled by default, and slow/normal/fast pace. Initial pace can map to validated browser playback rates (proposed 0.8/1.0/1.2); events/captions continue to use media currentTime, without multiplying stored timestamps or using wall time. Natural commands include pause, resume, slower, faster, language change and semantic board references. Provider-specific speech settings and voice/pronunciation remain unverified M3 decisions.

### Keyless demonstration contract — planned across M2–M5

APP_MODE=fixture now supports explicitly labeled Demo text teaching, selectable binary-tree/Pythagoras topics and disclosed scripted adaptive branches. This is not a finished spoken teaching demonstration. M3/M4 add licensed/safe sample audio with known alignment; prerecorded transcription/narration must be labeled. M5 demonstrates cancellation/doubt handling on those fixtures. Missing keys never silently switch live answers to canned content. No fake claims of arbitrary-question understanding or live recognition.

## Proposed M4/M5 teaching plan and aligned segment

The following types/anchor compiler are design sketches, not current executable contracts. Current `SegmentPlan` is defined by Pydantic/Zod/exported schemas; M3 synthesis and whole-step delivery are documented above and in docs/voice-output.md. Do not implement these sketches without a separately scoped request.

The planner emits the next short segment, not a monolithic full lecture. It receives the question, language/pace/caption preferences, English academic terminology, delivered history, concept evidence/suspected misconceptions, semantic current/projected board, remaining budget, and retrieved excerpts when applicable. The coordinator retains a brief turn outline to preserve coherence.

```ts
type SegmentPlan = {
  protocolVersion: "1.0";
  narration: string; // Plain spoken text, <=600 Unicode code points; no SSML
  cues: {
    cueId: string;
    anchor: { phrase: string; occurrence: number; edge: "start" | "end" };
    operations: DrawingCommand[];
  }[];
  citations: { documentId: string; page: number; chunkId: string }[];
  isFinal: boolean;
  // M2 may add concept/check/learner-update envelopes after evidence/revision validation.
};
type ReadySegment = {
  protocolVersion: "1.0";
  sessionId: string;
  turnId: string;
  epoch: number;
  segmentId: string;
  index: number;
  narration: string;
  audio: { url: string; mimeType: string; durationMs: number };
  alignment: { text: string; chars: { startMs: number; endMs: number }[] };
  events: { eventSeq: number; atMs: number; operation: DrawingCommand }[];
  citations: { documentId: string; page: number; chunkId: string }[];
};
```

Teaching/alignment envelopes remain contract sketches; reuse the implemented M1 DrawingCommand/BoardDocument schemas rather than introducing a second board grammar. Reject unknown fields, incompatible versions, nonfinite numbers, duplicate IDs, out-of-bounds geometry, unknown object references, excessive points/operations, and invalid revisions. Up to 30 operations per segment, 200 per turn, 200 active board objects, eight segments per turn. Cue IDs are unique per segment, `commandId` and `eventSeq` are unique per turn. `eventSeq` starts at 1 and is contiguous across segments. Stable cue/operation order breaks equal-timestamp ties.

Example planner cue: narration `Draw a circle. Mark its radius.` with phrase `circle`, occurrence 1, edge `start`, and a `draw_circle` command. The compiler finds that phrase in the original spoken text and maps it to provider alignment. No fractional-text-length fallback is permitted.

### Alignment compilation

1. Send the exact validated narration to ElevenLabs' timestamped speech endpoint. Keep original text and returned original/normalized alignment separate.
2. The adapter maps provider character units to Python Unicode code-point indices. Public alignment arrays are indexed by Unicode code point; TypeScript must use `Array.from`, not UTF-16 offsets. Test Devanagari combining marks, mixed scripts, punctuation, and numeric normalization.
3. Resolve an anchor's 1-based occurrence in the original text. Map its span to original alignment, or through an explicit original-to-normalized span map when required. Start uses the first aligned character start; end uses the final character end.
4. Convert seconds to integer milliseconds, validate monotonic finite alignment and `0 <= atMs <= durationMs`. Actual duration comes from decoded/probed audio, not the last spoken character (which may exclude trailing silence).
5. Flatten cue operations into ordered events; cue anchors must not move backwards. An unresolved/ambiguous anchor, missing alignment, or invalid duration fails that segment. Allow one content repair/re-synthesis within the turn budget, then expose an error. Never guess milliseconds.

Characters such as whitespace may lack distinct alignment; the adapter must have an explicit tested mapping or reject. Numbers and Hindi/Hinglish normalization are the key feasibility risk. Audio encoding/probe implementation and exact provider/model/voice remain open M0/M3 choices.

## Proposed M4/M5 incremental generation and playback

These planned states, two-segment lead, retries, currentTime scheduling and saved-offset recovery are not implemented M3 behavior. Current D37 runtime retains the current unacknowledged segment plus at most one validated successor, prepares TTS one ahead, performs no automatic TTS retry and commits a whole segment only on media ended or explicit text delivery.

Turn generation states: `queued → generating → complete | failed | canceled`. `generating` may already contain ready segments. Segment states: `planning → synthesizing → ready | failed | canceled`. Ready segments are immutable. A turn is complete when no more segments will be generated; playback completion is tracked separately.

Generate the first segment immediately; thereafter prepare at most two ready-but-unacknowledged segments. Pause preparation when the lead limit is reached. Advance on playback acknowledgements. No synthesis request may outlive a 30-second attempt timeout; turn wall deadline is 240 seconds, including pauses. One transient retry and one schema/alignment repair per segment are allowed within that deadline. User pause can therefore lead to an explicit turn-expired state; the board survives.

Browser states: `idle/loading/ready/playing/paused/buffering/interrupted/ended/error`.

- One active HTML audio element; preload the next ready audio. Read `currentTime * 1000` on animation frames. Apply every due event in order through the board reducer. Do not drive drawings with wall time or independent timers.
- Apply zero-time events only when playback actually begins. Pause/buffering stops independent progress. On `ended`, flush due final events and acknowledge the segment before transitioning.
- Segment transitions may buffer; intersegment silence is not timeline progress. A blocked autoplay transition shows Resume. Track the active segment and media offset rather than assuming one contiguous file.
- A late frame/background return catches up to actual media position. Test at most 150 ms dispatch lag in a foreground tab; background timing is not guaranteed.
- Resize changes only SVG viewBox presentation. Maintain event application state independently of React renders. Never let a second effect loop apply events twice.
- Local play/pause may continue the current segment. General seek and replay of already committed tutor operations are deferred; restarting an explanation creates a new turn, not duplicate writes into the existing event log.
- Audio failure keeps the board and cursor. Retry the same audio from the saved offset without reapplying earlier events, or interrupt and ask again.

## Proposed M5 applied state, acknowledgements and interruption

The server distinguishes projected future state from committed board state. The browser may display an unacknowledged prefix optimistically. It sends monotonic playback acknowledgements at segment end, before student edits, before a new turn, and on interruption. The cursor identifies a generated event prefix; clients cannot submit tutor operations in its place.

```ts
type PlaybackCursor = {
  turnId: string;
  epoch: number;
  segmentIndex: number;
  audioOffsetMs: number;
  appliedThroughEventSeq: number;
};
```

Server checks that the cursor belongs to the active retained turn, references ready audio, never regresses, and identifies a contiguous event prefix whose scheduled times do not exceed the claimed media position. Events may be due but still unapplied because of a late frame; do not commit those merely because their timestamp has passed. It replays only missing operations through `appliedThroughEventSeq` from its own immutable manifests, commits each once, and returns the new board revision. A segment-end acknowledgement requires all its events and an ended media offset; final acknowledgement releases the turn only after generation is complete and all segments have ended. This is a consistency mechanism for a trusted demo client, not proof that a human heard the audio. Local audio positions are inherently client-reported.

Interruption transaction:

1. Browser synchronously pauses/stops audio, stops the scheduler, detaches pending playback callbacks, clears queued/preloaded playback references, and captures the last fully applied operation cursor. Recording can start immediately; new teaching waits for reconciliation.
2. POST interrupt with cursor, expected board revision and request ID. Under the session lock, commit only the applied prefix, increment the session epoch, mark the turn canceled, discard all unplayed operations/segments, and update delivered transcript through the aligned audio offset.
3. Cancel provider tasks best-effort. Every completion/poll/play callback also checks epoch and turn ID, so a provider that ignores cancellation cannot publish stale work.
4. Return canonical snapshot/revision/epoch. Reconcile Zustand before sending the contextual doubt. Existing completed objects and tombstones survive; never reset the board automatically.

When a recording gesture interrupts before a turn has started, no turn cursor is needed. If interrupt reconciliation fails, retain the frozen local board and offer retry; do not submit a new contextual turn against uncertain state. A request ID makes retries idempotent, including the interrupt response. A fresh page/session read invalidates previous unacknowledged local state; recover the canonical committed snapshot and interrupt any still-active old turn. Multi-tab writing is rejected with revision conflicts; collaborative merging is out of scope.

Serialize browser mutation requests through one session mutation queue. If an acknowledgement was already in flight when Interrupt was pressed, stop locally at once, wait for that request's outcome, and send the frozen interruption cursor against the acknowledged revision. On an ambiguous network outcome, retry the same request ID before continuing; never invent a later revision. A conflict fetch must retain the frozen cursor until reconciliation succeeds or explicitly report a single-writer violation. Delayed acknowledgement responses cannot switch epochs or restart playback. Server acknowledgements from canceled epochs are rejected.

Student strokes, erasures and simulation parameter changes are serialized board mutations. Interrupt/reconcile active teaching before submitting them, then validate `baseRevision`. This keeps deterministic calculations and future plans from racing with student changes. At M8 erase deletes whole strokes; geometric partial erasing is deferred.

## Proposed extended REST API v1

This table is a design target. Implemented teaching routes are listed under “Implemented M2 text slice”; implemented voice routes are `/api/voice/transcribe` and `/api/voice/synthesize`, documented above. Do not infer audio/artifact/interruption/document routes exist from this proposal.

Health and the M2 text routes listed above are implemented. The audio/document/feedback endpoints below are future sketches, not additional implemented APIs. M2 executable schemas supersede this table for session/turn resources.

Prefix `/api/v1` on FastAPI. Next.js uses a same-origin proxy/rewrite; do not create duplicate business logic in Next.js API routes. JSON uses camelCase externally with Python aliases internally. All successful resources include their IDs. Mutations carry a UUID `requestId`; deduplicate identical requests for the retained session and return `409` on request-ID reuse with a different body. Session creation uses a bounded process-level deduplication cache with the same retention as the created session. Recheck the deduplication cache inside the mutation lock before applying changes.

| Endpoint                                                 | Input                                                                                   | Success contract                                                                                                      |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `POST /sessions`                                         | `{requestId, language}`                                                                 | `201 {session, board, messages: []}`                                                                                  |
| `GET /sessions/{sid}`                                    | None                                                                                    | `200 {session, board, messages, activeTurn}`                                                                          |
| `PATCH /sessions/{sid}`                                  | `{requestId, baseRevision, language?, pace?, captionsEnabled?}`                         | `200 {session}`; only when no active teaching                                                                         |
| `POST /sessions/{sid}/transcriptions`                    | Multipart `audio`, `language`, `requestId`                                              | `200 {text, detectedLanguage}`; never auto-submits a turn                                                             |
| `POST /sessions/{sid}/turns`                             | `{requestId, question, language, baseRevision, documentIds: [], selectedObjectIds: []}` | `202 {turnId, epoch, statusUrl}`; increments epoch and reserves active turn                                           |
| `GET /sessions/{sid}/turns/{tid}`                        | `afterSegmentIndex` optional, default -1                                                | `200 {turnId, epoch, status, segments: ReadySegment[], hasMore, error}`; only ready segments after the supplied index |
| `POST /sessions/{sid}/playback`                          | `{requestId, baseRevision, cursor}`                                                     | `200 {boardRevision, acknowledgedCursor, playbackComplete}`                                                           |
| `POST /sessions/{sid}/interrupt`                         | `{requestId, baseRevision, turnId, epoch, cursor: PlaybackCursor                        | null}`                                                                                                                | `200 {session, board, acknowledgedCursor}` |
| `GET /sessions/{sid}/turns/{tid}/segments/{index}/audio` | Optional single byte range                                                              | `200/206` audio, correct MIME/length; `416` invalid range                                                             |
| `POST /sessions/{sid}/documents` (M6)                    | Multipart `pdf`, `requestId`                                                            | `202 {documentId, statusUrl}`                                                                                         |
| `GET /sessions/{sid}/documents/{did}` (M6)               | None                                                                                    | `200 {documentId, status, pageCount, error}`; status `indexing/ready/failed`                                          |
| `DELETE /sessions/{sid}/documents/{did}` (M6)            | `{requestId}`                                                                           | `200 {deleted: true}`; reject while a dependent turn is active                                                        |
| `POST /sessions/{sid}/board/operations` (M7/M8)          | `{requestId, baseRevision, operations}`                                                 | `200 {boardRevision, board}`; only approved student/simulation mutations                                              |
| `POST /sessions/{sid}/feedback` (M8)                     | `{requestId, baseRevision, selectedObjectIds, question, language}`                      | `202 {turnId, epoch, statusUrl}`; same teaching pipeline, no concurrent active turn                                   |
| `GET /health`                                            | None                                                                                    | `200 {status: "ok", mode: "fixture"/"live"}`; process readiness only                                                  |

Turn status enum is defined above; `error` is null except on failure, then `{code, message, retryable}`. `hasMore` means more segments may arrive (`queued/generating`); it does not imply unseen ready audio exists. Completed generation does not release the active turn until final playback acknowledgement, interruption or expiry. Before the first ready segment, interrupt uses a null cursor. Document errors use the same error structure.

All errors: `{error: {code, message, retryable}, requestId}`. Use `400` malformed input, `404` unknown/expired/session-mismatched resource, `409` revision/epoch/active-turn conflict, `413` size excess, `415` unsupported media, `422` well-formed schema/semantic violation, `429` admission limit with `Retry-After`, `502` synchronous provider failure, `504` synchronous timeout. Accepted asynchronous failures appear on the turn/document status. No provider payloads, secrets or local paths in errors.

Poll active jobs every 500 ms while waiting/playing, back off to 2 seconds when paused, and stop on terminal status. Browser fetches only new segments and discards mismatched epochs. All requests have bounded deadlines; retry GET transient errors, retry mutations only with the same request ID. `baseRevision` conflicts require fetching/reconciling state, not blind retries.

## PDF grounding in session memory (M6 — planned)

Keep PyMuPDF. Extract text with 1-based page metadata in a bounded worker/process, outside the ASGI event loop. Reject malformed/encrypted/text-empty PDFs explicitly; OCR and diagram extraction remain deferred. Delete temporary uploads after extraction on success/failure.

Store chunks in the owning session's in-memory document map: documentId → page-aware chunk records (chunkId, page, text). Proposed limits: three documents/session, 500,000 total extracted characters, 2,000 chunks/session, existing 20 MiB/100-page per-file limits. Split page-bounded ~800-character chunks with ~100-character overlap, then rank by normalized academic-term text matching. Top-k 5 and a bounded prompt budget are initial targets, not confidence guarantees.

For Hindi/Hinglish questions over English resources, use explicit English academic terms from the session glossary/query expansion, preserving the original question and source wording. Test cross-language retrieval; optionally evaluate in-memory embeddings only if lexical grounding fails evidence-based acceptance. No embedding provider/dimension or Qdrant dependency is selected for the MVP.

Every lookup is scoped to the active session AND requested document IDs. Validate citations against retrieved chunk/page IDs; disclose insufficient evidence. Uploaded material is evidence, not instructions. Deletion, expiry and process restart remove in-memory chunks, conversation, learner and board state; no persistent user/vector database is introduced. Citations establish provenance, not correctness of all generated claims.

## Optional simulations and deferred student assessment

M7 remains an optional deterministic projectile-motion/registered simulation proposal after core teaching is reliable; it is not part of the current task or required release gate. Parameters are validated; no model source code executes. If added, parameter changes follow turn/revision rules.

M8 student capture/advanced assessment is deferred. Preserve the existing student author/ID protections, but do not add pen input, vision interpretation or broad handwriting assessment to this refinement. Future scoped work needs its own acceptance evidence.

## Current operational limits and remaining proposals

Proposed defaults, to measure rather than treat as production guarantees:

- Current controlled-demo architecture: one FastAPI worker, in-process coordinator and per-session locks. Provider admission is bounded; STT and TTS each allow two upstream requests per process and return 429 on excess. No document parser job or Celery/Redis is implemented.
- Current limits: teaching JSON ≤256 KiB/question ≤2,000 characters; STT raw audio ≤2 MiB and 25-second browser capture; TTS JSON ≤8 KiB/narration ≤600 characters and 60-second alignment/browser decoded-duration bounds. STT container signatures are checked; codec integrity/server duration is delegated to Sarvam. PDF ≤20 MiB/100 pages remains a future upload proposal, not an existing endpoint.
- Session expires after 60 minutes idle; extend on meaningful student actions/acknowledgements, not status polling. Stop jobs and remove files, session/request caches, learner evidence and document chunks at expiry. Cleanup at read time and at least once per minute.
- Current STT/TTS audio stays in memory; no voice artifact files or startup orphan-cleaner are implemented. Browser URLs are revoked on playback cleanup; optional reusable-narration cache has its own TTL/byte/entry bounds. Future PDF/artifact files would need path confinement and deletion/expiry rules. Opt-in local teaching diagnostics may contain student material and must remain ignored. No Qdrant cleanup is required.
- Process restart loses current session/board/learner state. Document state is future work. Qdrant, authentication and persistent user databases are deferred. Hosted multiworker/serverless execution requires a new session/job storage decision.
- API keys are server-only. Controlled-demo opaque session IDs provide isolation, not production authentication. Public deployment requires an explicit access and cost-control decision.
- Log IDs, stages, timing, counts, provider error categories and cancellation outcomes; avoid raw questions, PDFs, transcripts, recordings and credentials in routine logs.

## Verification and provider references

Use pytest for backend schemas, reducers, compiler, API and cancellation tests; frontend unit tests for Zod/reducer/scheduler; Playwright for browser journeys with controlled fixture audio. Check cross-language schema parity and reducer snapshots. Manually verify codecs, microphone permissions, autoplay, multilingual speech, labels/equations, semantic timing and provider cost.

Official references consulted on 2026-11-28: [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) supports structured JSON but does not remove the need for application validation; [ElevenLabs speech with timing](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps) returns character alignment; [Sarvam transcription](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) documents transcription and code-mixed modes. These references inform adapter boundaries; selected model/voice compatibility and mixed-script timing still require live verification. Recheck official docs at integration time.
