# Architectural decisions

## D42 - Keyless local Compose packaging for submission

Date: 2026-11-30. Status: implemented and verified with absent and example environment files.

Package the existing production Next.js frontend and single-worker FastAPI backend in two Linux containers. Compose defaults to labeled fixture teaching with no required env_file; explicitly interpolate only existing backend settings and optional host ports. The frontend's build/runtime rewrite is fixed to the internal api:8000 service, independent of native-development host configuration. Secrets go only to API runtime environment, never build arguments or copied dotenv files. Reuse lockfiles and existing version selections; no database, proxy layer, architecture/UI/provider change or dependency addition. Keep missing-key failures explicit and leave other provider errors/lesson behavior intact. Docker/keyless browser checks passed; live provider eligibility remains separate. This is local submission packaging, not production deployment.

## D41 - Doubts do not automatically advance a retained graph lesson

Date: 2026-11-30. Status: implemented for the BFS interruption bug; controlled evidence in PROGRESS.

Retain authoritative board/history/progress while excluding focused doubts from automatic graph-mode schema/compilation. Explicit Resume and delivered-check answers retain existing paths. Allow direct completion or multiple distinct answer segments; do not force a single segment or deduplicate intentional later questions by text. Reject graph/traverse_graph lesson advancement during a doubt. Do not prepend a visual-purpose prefix for an empty focused-doubt batch; preserve legacy behavior outside this scope. Verbal doubt answers use teaching=null and may use the existing 600-character bound. Unclosed sentences/exact repeats use the existing one-repair budget; provider cutoffs are never parsed or published as complete output.

Claim recorder/capture callbacks once and recheck submission state after interruption. Retain server request-ID replay, segment queues, media clock and history idempotency. Temporary opt-in ID/finish-reason traces distinguish separate questions, valid segment continuations, repairs and provider failures; no content in new traces. No public schema/version, provider/token-budget, UI or dependency redesign. Human semantic quality remains a separate acceptance gate.

## D40 - Hackathon polish at rendering and deterministic placement seams

Date: 2026-11-30. Status: implemented for the explicit hackathon polish request; controlled acceptance in PROGRESS.

Reuse the React/Zustand classroom, SVG renderer, visual-action compiler and media-clock player. Make the board primary, put transcript/composer beside it and supported controls below; disclose technical settings/metrics. No UI library, external API or alternate playback engine. Keep actual audio and session states distinct.

Interpret arrays only through explicit array_cell semantics and bounded existing labels; unknown content retains generic wrapping. Center labels within their existing boxes. Fit changes only the camera on explicit request. New array cells prefer aligned rows; internal first-placement semantic graph plans allow centered half-columns without changing provider schemas. Supporting text prefers a separate band and reserves wrapped capacity. Existing IDs/revisions, explicit slots, collision validation and transactions stay authoritative. Full layout still fails safely; no eviction or temporary lifecycle is invented. Computed traversal facts style current/processed nodes via ordinary commands.

Rejected: hardcoded product demo sequences, provider/orchestration changes for aesthetics, moving existing objects during narration, broad scaling or silent clears, weaker collision tests and new dependencies. Regenerated routed fixtures change geometry/segment counts and must retain Python/browser overlap proof. No public schema/version change; live voice/model quality remains separate.

## D39 - Bounded media endpoint precision tolerance

Date: 2026-11-30. Status: implemented for the user-observed playback rejection.

Evidence: Brave decoded duration 12.863855 s versus original alignment and timeline end 12.864 s (0.145 ms excess), followed by a second user-captured clip with decoded duration 14.767891 s versus original alignment and timeline end 14.769000 s (1.109000 ms excess under 1 ms allowed). Accept up to 5 ms of endpoint excess, inclusively with machine-epsilon comparison precision, using one shared browser helper. This covers both measured millisecond-quantized ElevenLabs 44.1 kHz MP3 clips with small headroom while keeping finite/positive duration, the 60-second maximum, original-alignment fidelity checks, and strict rejection of truncated audio (> 5 ms short).

Follow-up: a repeated generic rejection without new metadata does not justify expanding this bound. The browser now distinguishes invalid duration, over-limit duration and timing mismatch, showing numeric endpoints/excess for the latter. No audio/text/key logging or additional timing fallback. Capture the new error, and verify the serving frontend if the removed generic wording persists. The separate playback-validation metric remains deferred.

Apply the same bound on actual ended; settle the timeline endpoint to finish accepted trailing commands/strokes. All ordinary dispatch, pause, seeking and interruption retain actual media time. Alternatives rejected: lifting all duration checks, a broad frame-sized/percentage tolerance, estimating or scaling timestamps, and changing only startup (which would still fail final delivery). No protocol/provider/backend/dependency changes. Regression proof uses the exact reported values and rejection/terminal-completion cases. Broader diagnostics/telemetry and live replay remain outside this fix. This supersedes the undiagnosed-error status in earlier handoffs for this measured case only.

## D38 — Scoped audio cursors reconcile interrupted teaching prefixes

Date: 2026-11-30. Status: implemented for the explicitly requested M5 push-to-talk/session/resume slice; controlled acceptance and live limits in PROGRESS and [sessions](docs/sessions.md).

Retain the in-memory REST session and explicit local/server state machine. Before emitting scoped speech, validate the ready segment and expected board against server state; register original alignment/timeline metadata under playbackId. On microphone press, synchronously pause/sample/dispose browser playback, finish due-started strokes atomically and cancel future work before awaiting a server transaction. Reconcile only that registered operation prefix, safe visual bindings/layout and aligned heard text. Partial segments cannot commit their full check/learner update or become delivered prerequisite coverage. An already accepted whole-step acknowledgement remains canonical, with exact revision/turn proof rather than duplicate replay.

Use request IDs plus turn IDs/epochs/revisions, tombstones for unknown in-flight question requests, cancellable HTTP/TTS and stale publication fences. Retain generation capacity until an uncancellable synchronous worker actually exits. Retry uncertain reconciliation using the original cursor/body/key and coalesce concurrent retries. Keep capture independent of the server round trip; submit an interruption transcript only after reconciliation. Ordinary idle STT remains reviewable/manual. Actual capture/playing state is browser-owned; canonical topic/history/board/preferences remain server-owned. Do not remount recording solely because busy/turn epoch changes.

Resume explicitly creates a fresh turn against the preserved scene and saved original question/lesson, allowing focused doubt answers and continuation/replanning without restarting canceled audio or drawing IDs. Nested doubts retain the original resume context. Keep planned topic metadata even when interruption beats the first ready segment; it does not establish delivered learning coverage. The authored TCP fixture demonstrates ACK-driven idealized slow-start growth and original-curve reuse. Server-registered tokens bind timing to a plan; they are not authentication credentials and cannot prove physical audibility.

Alternatives rejected: losing/clearing the board, committing an entire unheard step, saving fractional SVG geometry, replaying old audio, trusting arbitrary client snapshots/unregistered timing, counting tutor output as learner evidence, blocking microphone capture on the network, adding VAD/WebSockets/database infrastructure, or silently changing providers. Atomic finish of a partly drawn due operation is a visible tradeoff that preserves the existing reducer grammar and ID/revision semantics. Refresh/durable recovery and live physical-device quality remain outside verified acceptance; the prior generic media-metadata error is not repaired by this task. Contracts are additive (`interrupt.v1`, `resume.v1`, scoped synthesis IDs, session state/position, interrupted turn/message metadata); teaching/drawing version remains 1.0. No dependencies, configured model, secrets, billing or deployment changes.

## D37 — One-ahead preparation and measured REST responsiveness

Date: 2026-11-30. Status: implemented for the explicitly requested pipeline optimization; controlled before/after measurements and regression evidence in PROGRESS and [pipeline performance](docs/pipeline-performance.md).

Continuation review, 2026-11-30 (documentation only): the user reports good operation, but a screenshot also shows a generic browser metadata rejection. Successful TTS-request counters do not measure decoded-audio/playback acceptance; the rejected condition and clip metadata were not captured. Do not interpret prior 402/404 provider probes as a current universal blocker, or infer a duration/padding cause from the wording. Cause-specific numeric diagnostics, a playback-validation error counter and any validated correction remain proposed next work, not delivered features. Retain the existing 60-second/alignment bounds and original-vs-normalized distinction until evidence supports a narrow policy change. Current configuration presence and user feedback do not replace systematic live quality/performance evidence. No new protocol, dependency, provider or implementation decision is made by this handoff.

Begin speech from the first validated short segment, with auto-speech enabled for new lessons and an explicit text-only option. On actual playing, request only the next teaching segment and synthesize it during current playback. Retain one current and one queued speech item. A prepared successor cannot play or draw until current ended and canonical delivery succeeds. Keep failures of speculative work separate from useful current speech; no hidden provider retries. Preserve existing short segment/operation/turn bounds rather than split validated plans or request full lessons upfront.

Use explicit private projected board/binding context for that one successor, labeled prospectivePlayback/prospectiveConceptIds. Canonical messages, completed coverage, introduced concepts, learner evidence, board and bindings remain acknowledged-only. A narrow prerequisite rule permits conditional pending concepts only in prospective context. Check the successor's expected starting board against the canonical snapshot before execution. This extends the old delivery-only generation rule without implementing M5 partial-prefix transactions.

Bundle canonical session/turn responses for question and delivery, keeping legacy routes. Poll only active preparation at 150 ms. Bound server generation to two occupied jobs, retaining admission until an uncancellable provider thread actually exits; discard canceled results. Stop/scope change aborts browser work and explicitly cancels accepted speculative jobs. Already-ready work cannot generate another successor without playback. Restart can resume a canceled missing continuation. Reject stale replay bundles and stale reconciliation responses instead of applying old snapshots to a new session.

Add numeric, bounded memory telemetry for STT, LLM, validated generation, TTS, first actual audio, step gaps and audio-clock dispatch error. Include success/error/cancel outcomes; exclude content/keys/audio. Record server request timing and actual planner duration without treating fixture latency as live-provider evidence. Keep the existing required stack, models, dependencies and paid-service settings unchanged.

Alternatives: full-lesson batching, more speculative slots, automatic retries, raw sentence splitting, streaming/WebSockets, or a new queue service. Rejected: measured overlap plus removing round trips already reduces inter-step delay substantially while preserving deterministic execution. The final controlled nine-run comparison records median first audio 1261.5→1150.5 ms, median gaps 1151.4→220.5 ms, and 200→146 API requests, with exactly 24 generation/TTS calls in each condition. This is local fixture/silent-media evidence, not a live-service performance promise. Affected contracts: additive TurnView preparingIndex/timings, new prefetch.v1 and lesson-update.v1; drawing/teaching version remains 1.0. Privacy, media-clock authority, server commitment and M5 boundaries remain intact.

## D36 — Compile aligned M4 timelines and render a segment preview from media time

Date: 2026-11-30. Status: implemented; mocked clock and synthetic Chromium acceptance recorded in PROGRESS. Live spoken alignment quality remains unverified.

Reuse SegmentPlan's existing phrase/occurrence/edge/operationIndices and canonical drawing commands. Add paired segment/snapshot input and optional timeline.v1 output to synthesis.v1; preserve narration-only clients. Reject incomplete/invalid operation replay before synthesis. Resolve Unicode-normalized cue spans only against validated original TTS alignment; reject numeric/text expansion without an explicit mapping. Keep normalized alignment separate. Preserve operation dependencies and stable order for simultaneous events. Default/bounded create durations are clamped to aligned speech; decoded media duration is independently checked by the browser.

Use separate generation, schema validation, media scheduler, snapshot/reducer executor and SVG progress renderer. One owned requestAnimationFrame loop samples currentTime; it never integrates frame timestamps or wall time. Pause/waiting stop the loop; a network stalled event alone does not imply playback stopped. Seeking reconstructs the current segment from its starting snapshot, with no duplicate canonical writes. Measure audio-clock dispatch lateness, not hardware/paint/semantic accuracy.

Keep server history and committed board authoritative through the existing ended → whole-step delivery boundary. Stop freezes applied classroom preview and cancels future events; no partial server reconciliation or new interruption endpoint is added. Replay starts from the canonical segment snapshot. M5 remains required for applied-prefix reconciliation. Provide a live authored circle demo and a separately labeled keyless silent timing fixture. No dependency/provider/model/infrastructure change, paid probe, stored audio or deployment.

Alternatives rejected: guessed text-length timing, independent CSS animation clocks, using normalized speech as original text without a span map, reordering dependency-bearing commands by timestamp, changing the drawing grammar, silently retrying paid synthesis, or prematurely implementing M5 state transactions. A conservative error/text fallback preserves timing and spending provenance. Changes to cue acceptance (NFKD/casefold/punctuation matching) are shared in Python/TypeScript; teaching protocol version remains 1.0. Affected contracts: synthesis-request.v1, synthesis.v1 and new timeline.v1; canonical drawing/session/turn fields are unchanged.

Updated: 2026-11-28. **Accepted** means a user requirement; **proposed** is the default design to implement and validate; **implemented** has milestone evidence in `PROGRESS.md`; **open** requires evidence/selection. The earlier Node/Canvas/whole-lesson proposal is superseded by this specification. D01-D35 below preserve dated decision history: implementation-status wording is historical where superseded by D36/D37 and the authoritative PROGRESS handoff. Provider evidence must be assessed per provider/model and test scope, not from old blanket status labels.

## D01 — Required stack

Status: **accepted**.

Next.js, TypeScript, Tailwind, Zustand, FastAPI/Python, custom SVG, Gemini structured outputs, Sarvam STT, ElevenLabs timestamped TTS, KaTeX, PyMuPDF, Pydantic and Zod remain the user-selected stack. Qdrant was originally selected but is explicitly deferred from the hackathon MVP by the Bharat refinement. No working integration was removed or replaced. Do not substitute earlier React/Vite/Express/Canvas proposals. Runtime versions are pinned; provider model/voice choices remain open.

Reasoning: adhere to the requested product/tooling direction. Consequence: Python/TypeScript validation and board reducers require contract parity tests; the selected stack adds multilingual/audio integration risk that fixtures alone cannot resolve.

## D02 — Core MVP and extensions

Status: **accepted scope; M2 text implemented with fixture evidence, live verification pending; M3 onward unstarted**, per the Bharat refinement on 2026-11-28.

M0–M5 form the reliable core teaching gate, now including evidence-based adaptation and misconception tracking. Session-memory PDF grounding at M6 and release hardening at M9 complete the hackathon MVP. M7 simulations are optional after reliability; M8 advanced drawing assessment is deferred. This updates the original broader extension scope using the user's explicit refinement. Alternative: build every feature shallowly in parallel. Rejected because state/timing/conceptual teaching quality underpin the experience.

Consequence: report incomplete milestones honestly; a core demo does not fulfill the entire product backlog.

## D03 — Structured, deterministic teaching

Status: **accepted invariant; proposed grammar**.

LLM output is narration, anchors and whitelisted board operations. Backend validates and resolves IDs before publishing. Renderer code, graph functions and simulation calculations are developer-authored. Alternatives: model-generated HTML/SVG/JavaScript or arbitrary symbolic evaluation. Rejected by the no-generated-code requirement and reliability needs.

Consequence: initial diagrams/graphs use a limited vocabulary; new primitive/simulation types require schema and test changes.

## D04 — Short incremental segments with real alignment

Status: **accepted approach; open provider compatibility**.

Generate 1–3-sentence segments and publish each after its audio/alignment is valid. Phrase anchors compile against actual ElevenLabs timing. Playback reads the active audio clock. Alternative: fractional positions, guessed durations or waiting for a full lesson. Superseded because timestamps and low-latency segments are explicit requirements.

Consequence: anchor mapping across number normalization and mixed scripts is a critical spike. No timing guess fallback. Sequential segments can introduce audible gaps; measure before adopting streaming/WebSockets.

## D05 — Stable object IDs and authoritative applied state

Status: **accepted identity requirement; proposed reconciliation**.

Objects retain UUIDs through updates and have tombstones after deletion. Server keeps committed state separate from projected future teaching. Browser acknowledges a generated event prefix, and server replays its own operations. Alternative: send a freeform board snapshot after every frame or commit all planned objects at generation time. Rejected due to drift and contextual references to unseen objects.

Consequence: duplicate operations, revisions and partial playback must be tested across Python/TypeScript. Session-persistent IDs do not imply storage across process restarts.

## D06 — Interruption via immediate stop and epoch barrier

Status: **accepted behavior; proposed mechanism**.

Interrupt locally first, reconcile the applied prefix, increment epoch and cancel the turn. Best-effort task cancellation is supplemented by epoch checks on every publication/playback response. New contextual questions wait for reconciliation. Alternative: only cancel HTTP requests. Rejected because already-running providers and late callbacks may still finish.

Consequence: network failure may delay the next answer, but never permits stale drawings. Push-to-talk/button interruption is the initial UX; always-listening VAD and automatic resumed plans are deferred.

## D07 — REST, single process, retained in-memory sessions

Status: **accepted REST-first; proposed storage**.

Use polling, per-session locks and a bounded in-process coordinator on one FastAPI worker. Sessions, learner evidence and document chunks expire after 60 minutes idle. Retrieval also stays in memory for the MVP. Alternatives: WebSockets, Redis/Celery, Qdrant and durable application databases. Deferred until measured latency/hosting/durability needs justify them and scope is authorized.

Consequence: process restart loses histories/boards; multiworker/serverless deployment is incompatible without redesign. A public service needs access/cost controls beyond opaque IDs.

## D08 — Canonical schemas and cross-language parity

Status: **implemented for M0 health and M1 board contracts**; extend as later contracts arrive.

Canonical Pydantic models export JSON Schema; frontend uses explicit Zod counterparts and shared valid/invalid fixtures. Vitest compares the Zod-generated structural schema to the committed Pydantic export, ignoring only descriptive `title` and `$schema` metadata. Python verifies the committed schema matches its model, and the exporter supports `--check`. This avoids an unverified code-generation dependency for a two-field initial contract. Reassess generation when teaching unions exist; Gemini still gets a supported smaller schema plus application-side validation.

Alternative: independently evolving hand-written types without parity checks. Rejected because TypeScript compilation cannot validate provider/network data.

M1 adds canonical Pydantic/Zod discriminated board unions and exported JSON Schemas. For these larger unions, shared valid/invalid command fixtures and reviewed replay snapshots compare semantic behavior across Python and TypeScript rather than pretending JSON Schema can express every runtime refinement. Health retains structural-schema comparison. The applied journal stores structured commands, so idempotency/content checks do not depend on cross-language float/string formatting. No board HTTP API is introduced yet.

## D09 — Language and media feasibility

Status: **open**, resolve during M0 investigation and M3 live checks.

Product modes are English, Hindi and Hinglish. Choose actual Gemini model, Sarvam model/mode, ElevenLabs model/voice, demo browser, recording codec and audio encoding. Verify code-mixed transcription, pronunciation, Devanagari font coverage, Unicode index units, normalized-text mappings and duration measurement. Do not invent a provider locale named Hinglish.

Evidence: at least three curated utterances per language, original/normalized alignment samples, actual browser playback/duration comparison and recorded failure behavior. If a combination fails, change model/voice/configuration and document limitations; do not silently drop a required language.

## D10 — Text-PDF RAG and embeddings

Status: **superseded for the MVP by D21**; PyMuPDF remains selected.

Original proposal: PyMuPDF extraction plus Qdrant/embeddings for page-aware retrieval. The user's refined MVP explicitly removes the vector database prerequisite in favor of session-owned in-memory chunks and simple retrieval. Do not implement this original infrastructure plan. Sending entire PDFs on every turn or adding an orchestration framework remains unnecessary.

Consequence: scanned PDFs and visual diagram extraction are unsupported initially. Citation validation checks retrieved provenance; content faithfulness still needs evaluation. Confirm PyMuPDF licensing suitability for intended distribution during setup/release review.

## D11 — Simulation registry

Status: **optional/deferred simulation; accepted deterministic/no-code constraint**.

First simulation is projectile motion without drag. Fixed-step animation and analytical/reference calculations use bounded parameters. LLM selects a registered type and values. Alternative: generated simulation source or an arbitrary expression language. Rejected because execution safety and correctness are harder than a narrow useful demo.

Consequence: new simulations require implementation/tests; simulation controls interrupt active teaching to avoid context races.

## D12 — Student drawing interpretation

Status: **deferred from the hackathon MVP**; no assessment integration authorized by this task.

If student input/assessment is later requested, preserve attributed IDs and prefer constrained deterministic feedback before broader vision interpretation. Do not add advanced handwriting/drawing assessment, vision adapters or evaluation infrastructure before the core bilingual adaptive tutor is reliable.

Alternative: claim general handwriting/math recognition from raw stroke coordinates. Rejected as unverified. The UI must state supported feedback scope and express uncertainty for unsupported work.

## D13 — Deployment, access, spending and durability

Status: **open before deployment**, local controlled demo is proposed.

Choose hosting, HTTPS/proxy strategy, temporary audio storage, spend cap and retention/access expectations before deployment. Qdrant, authentication and persistent user databases remain deferred; prefer controlled-demo access over introducing that infrastructure. A local single-process design cannot simply be moved to multiple ephemeral workers. No deployment/publication is authorized by this refinement task.

Resolve with actual constraints and update the storage/API decisions before publishing. Do not introduce full production infrastructure solely for a hypothetical future host.

## D14 — Versions, rendering and media tooling

Status: **rendering resolved at M1**; media/provider tooling remains open for M3.

Runtime versions, package managers and schema-parity tooling were selected at M0. M1 selected bundled Latin/Devanagari fonts and controlled KaTeX-in-SVG foreignObject rendering, with verified clipping and trust-disabled macro policy. Never inject model-provided raw markup. Audio-duration tooling remains a later decision.

M0 selected Node 22.20.0/npm 10.9.3 and Python 3.12.13/uv 0.11.27. Next.js 16.4.6, React 19.3.1, TypeScript 6.0.3, Tailwind 4.3.5, Zustand 5.1.0 and Zod 4.6.7 are exact npm dependencies; FastAPI 0.165.0, Pydantic 2.14.4 and all Python transitive dependencies are frozen in `apps/api/uv.lock`. Use `npm ci` and `uv sync --locked`. ESLint 10 and Ruff provide linting; Prettier and Ruff provide formatting. Vitest/pytest/Playwright provide initial checks. Backend TestClient uses `httpx2`, as the installed Starlette deprecates `httpx`.

M1 bundles Noto Sans/Devanagari 5.3.0 and KaTeX 0.19.1. Controlled SVG foreignObject rendering, local fonts, trust-disabled macro policy and equation fallback were verified in Chromium, including a Devanagari label. Audio codec/probe and live provider compatibility remain open. No speech capability is implied by font support.

## D15 — Shared environment and local communication

Status: **implemented at M0, 2026-11-28**.

One ignored root `.env` is copied from `.env.example`. Pydantic Settings resolves it relative to the source file rather than the shell working directory, and Next config loads the same root through `@next/env`. Process variables override file values. Only `APP_MODE`, JSON-array `CORS_ALLOWED_ORIGINS` and server-only `API_INTERNAL_BASE_URL` are configured now; provider secrets arrive with their adapters.

The browser calls relative `/api/v1/health`; Next rewrites it to the configured FastAPI HTTP(S) origin. Alternative: expose a public API base URL and use cross-origin browser calls. The same-origin approach avoids client environment/build coupling. Environment-based CORS still supports explicitly permitted direct clients; wildcard origins are rejected and only M0's GET method is allowed. Expand methods deliberately when later routes are implemented.

Consequence: restart both apps after settings changes and rebuild production when the rewrite destination changes. Health reports process readiness and mode, never provider readiness. Fixture mode currently identifies the scaffold, not a generated lesson. The Next-generated frontend `AGENTS.md` is retained alongside root instructions.

## D16 — M1 command vocabulary and restricted expressions

Status: **implemented, 2026-11-28**, explicitly requested for M1.

The first implemented v1 contract uses the requested named drawing commands, nested kind-specific data, stable IDs, same-kind replacements and bounding-box movement. This supersedes the earlier unimplemented generic op/create/rect/ellipse/graph sketch. Explicit fixture IDs are allowed; omitted IDs generate UUIDs. Future teaching must reuse this grammar, not create a parallel renderer protocol.

Function plotting uses a bounded Pratt parser and allowlisted math functions in Python and TypeScript. The user requested a restricted expression parser, expanding the initial proposed linear/quadratic registry. General-purpose expression runtimes, JavaScript evaluation and model-generated SVG remain excluded. Sampling is fixed at 241 points and breaks at invalid values/large jumps; it is not a symbolic or exact discontinuity engine.

Consequence: new commands need schemas, deterministic reducer behavior and tests; new kinds also need an exhaustive SVG handler. No new provider or session behavior is part of this change.

## D17 — Local snapshots and cosmetic drawing animations

Status: **implemented at M1, 2026-11-28**.

Use a per-board Zustand factory, ordered objects, revisions, tombstones and an applied command journal. Validate/commit command batches atomically. JSON restore validates the full document and suppresses creation animation replay. Alternative: global singleton state or raw object insertion. Rejected due to SSR leakage, invalid renderer input and lost identity history. Snapshot validation is not a substitute for future server authority.

SVG pathLength/dashoffset and text/equation reveal animations provide immediate progressive drawing with reduced-motion support. They are deliberately cosmetic in M1; M4 must adapt progress to the audio clock and M5 must cancel unplayed events. No independent lesson scheduler has been added. The JSON playground is gated server-side to development, with a production 404 test.

Consequence: pan/zoom is local UI state, excluded from snapshots. Object editing handles/freehand capture remain later work; ID mutations are already supported through commands. Bounded LaTeX syntax beyond the shared lexical policy can fall back to plain “Equation unavailable” in KaTeX.

## D18 — Lightweight layout above the drawing protocol

Status: **implemented as an explicitly requested M1 extension, 2026-11-28**.

Keep the 13 drawing commands unchanged. A small TypeScript layout layer uses deterministic geometry to plan rows, columns, alignment, fit, groups and labeled straight connections. Painted bounds include strokes/arrowheads; text/equation occupancy uses explicit boxes and shared approximate wrapping. Alternative: a large graph framework or DOM-only getBBox-driven placement. Rejected because these small diagrams need predictable, provider-free calculations with no new dependency or asynchronous font/animation measurement.

Optional snapshot layout metadata records flat groups, label containment, connector topology and specific reasoned overlap pairs. Pydantic/Zod validate references, both reducers prune deleted references, and old snapshots remain readable. Grouping is not a blanket overlap exemption. Metadata does not advance geometry revisions; planned geometry remains ordinary journaled commands.

Diagnostics are advisory for raw commands; layout helpers fail clearly when a fit or straight connector cannot be made. No obstacle-avoiding router, automatic graph/tree solver, nested groups or exact font-ink measurement is included. Python currently validates/preserves intent, while placement/intersection calculations are TypeScript-only. Server-side planning enforcement is a later integration decision, not a claim of existing M2 functionality.

## D19 — Native-language conceptual scaffolding and adaptation are core

Status: **accepted refined scope, 2026-11-28; runtime planned for M2–M5**.

Prioritize Indian learners studying English-medium material in a more comfortable spoken language. Hindi/Hinglish explanations preserve English academic terminology; English remains a mode/fallback. Track demonstrated understanding, weak concepts and suspected misconceptions with session-local student/check evidence. The alternative of making adaptation a stretch goal is superseded by the user's explicit core requirement.

Consequence: a static translated explanation is insufficient for the final MVP. Test remediation and revision of misconceptions without inferring ability from language fluency, accent, silence or tutor narration. No permanent learner profile/database is needed.

## D20 — Minimal semantic readiness, reuse existing serialization

Status: **implemented, 2026-11-28**.

Audit found existing IDs, revisions, author/source attribution, order, bounds, groups, label containment, connectors and JSON snapshots sufficient for geometry/state. Only object-level meaning was missing. Add optional `semantic` label/role/relationships to existing object/create/update schemas in Pydantic/Zod, with metadata-only updates, active-ID validation and deterministic deletion cleanup. Reuse command journaling and Zustand serialization; no renderer/layout rewrite, second store, reference resolver or provider integration is needed now.

Alternative: introduce a parallel semantic database, new command family or automatic meaning inference for old fixtures. Rejected as unnecessary and prone to drift. Labels/roles are required when semantic metadata is supplied, but generic legacy commands remain valid. Future M2 teaching must annotate relevant objects and clarify missing/ambiguous meaning. Descriptive links do not prove a valid tree; traversal/cycle checks are future resolver work.

Deletion prunes links on affected survivors and increments their object revisions once, while the board increments once per command. Explicit semantic null clears meaning; omission preserves it. Full snapshots already carry the new field. Unknown/self/duplicate links are rejected, not silently repaired. Source/identity/geometry are unchanged.

## D21 — Session-memory PDFs and explicit keyless demonstration

Status: **accepted refined direction; implementation planned at M2–M6**.

Keep PyMuPDF but store page-aware chunks in session-owned memory, with requested-document filtering, simple ranked text retrieval and English academic-term query expansion for Hindi/Hinglish questions. Qdrant and an embedding service are not prerequisites. Evaluate in-memory embeddings only after retrieval evidence demonstrates a need. Delete temporary PDFs after parsing and all chunks on session expiry/deletion/restart.

Keep a clearly labeled demo mode without secret keys: fixture segments, sample audio/alignment and scripted adaptive branches. Current fixture health/playground is only a foundation, not finished spoken/adaptive teaching. Never silently replace live output or claim prerecorded transcription was recognized live.

Consequence: process restart loses documents, learner state and conversations; this is acceptable for the controlled hackathon MVP and must be visible. No authentication, persistent user database, complex queues or optional simulation/assessment work is required before the core teaching gate.

## D22 — M2 text delivery, bounded evidence and provider boundary

Status: **implemented, 2026-11-28; live Gemini compatibility unverified**.

M2 reuses DrawingCommand, BoardDocument, reducers and the existing Next rewrite. Implement REST session creation/read/preferences, question/turn polling and `POST /sessions/{sid}/text-delivery`. SessionView is a flat versioned resource with board/messages/concepts and preferences; TurnView is returned from both acceptance and polling. These are executable M2 contracts; the later audio resource sketches remain future work. No new runtime dependency, storage service or deployment is needed.

Reserve create aliases and command IDs before publication. Retain exactly one unacknowledged text segment; a delivery acknowledgement commits that entire server-held manifest, adds the delivered tutor message/check and validated learner update, then starts the next segment. A final acknowledgement releases the turn. Alternative: commit on generation or treat polling as delivery. Rejected because unseen teaching would enter board/history/evidence. Text acknowledgement is a trusted-client display claim, not evidence that a learner read/understood it; M5 audio-prefix reconciliation is still unimplemented.

Sessions have per-session locks, UUID mutation deduplication, board revision/turn/epoch checks, 60-minute idle expiry, 30-second cleanup, 240-second turn deadline, two concurrent segment jobs and 100 retained sessions. Polling does not renew retention. Additional bounds: 100 turns/400 messages, 500 mutation receipts, eight segments, 30 operations/segment, 200/turn and 100 KiB/100-object planner context. Reject admission instead of queueing without bounds. Start-fresh/reload creates an independent session; old retained sessions expire. Single process only; memory is lost on restart.

The deterministic resolver accepts explain/highlight/remove plus left node, second equation and right subtree, with optional “the”. It checks ties, hierarchy connectivity, cycles/multiple parents, bounds and ownership. Subtree deletion includes explicitly linked tree edges/labels and enumerates individual existing erase commands; geometry/groups never imply descendants. Other phrases are not destructive resolver intents. No general language/voice parser or automatic graph repair was added.

Learner updates use a disclosed exact-answer binary-tree rubric linked to the current student message. A wrong claim creates a suspected misconception/weak concept; explicit corrected reasoning dismisses it and records demonstrated understanding. This bounded rubric runs in both modes. Provider prose, silence, language and tutor output cannot update learner state. Alternative: accept arbitrary provider mastery assertions. Rejected because referential validity alone does not establish pedagogical evidence. General assessment, richer concepts and human bilingual quality review remain unverified limitations.

Gemini uses the official [structured-output REST Interactions example](https://aistudio.google.com/docs/structured-output), consulted 2026-11-28: configured model, API revision `2026-05-20`, `store:false`, a small JSON schema, and application validation of the encoded existing-command array. The model and key must be supplied together; no default model/account support is assumed. Socket timeout is 25 seconds, coordinator deadline 55 seconds including one validation repair; actual transport slots remain bounded if a canceled thread is still exiting. Provider failures never silently produce demo lessons. Deterministic reference resolution/rubric logic is shared local behavior in both modes. Mocked transport tests pass; live response shape/model/schema compatibility and quality are not established without credentials.

Affected contracts: `session.v1`, `turn.v1`, `segment-plan.v1`; counterparts live in `schemas/teaching.py` and frontend `features/session/schema.ts`. Existing board protocol remains unchanged. Fixture geometry is exported from the existing TypeScript layout helpers into reviewed `fixtures/teaching-tree.json`, avoiding a second server layout engine.

## D23 — Align M2 with the original M2.1 interactive teaching protocol

Status: **implemented with mocked/fixture/browser evidence, 2026-11-28; live provider verification pending**. Supersedes D22's smaller teaching envelope, encoded command string and scripted-only learner inference. D22's session, delivery, bounds and cancellation boundaries remain in force.

Extend the existing version 1 teaching contracts additively rather than introducing another endpoint, board vocabulary or store. A lesson has an opaque ID, topic, bounded learning objectives and optional brief outline. Published segments carry lesson/turn IDs, narration, existing DrawingCommands, exact phrase cues assigning operation indices, existing-object references, optional source references/check/understanding updates, layout intent and continuation status. Legacy plans without the additive fields still validate; publication fills lesson identity, whole-narration cues and continuation defaults. Strict older consumers must adopt the matching updated schemas. No audio times are estimated.

The typed TeachingContext projects the **committed rendered scene**, including semantics and layout, recent messages, acknowledged/completed segments, current lesson/topic/objectives, self-reported proficiency, language, English terminology preference, pace, concept evidence and optional provided document excerpts. Queued/projected commands are excluded. A new explicit topic starts a new lesson; follow-up questions preserve lesson identity and reuse the scene. The existing `/sessions/{sid}/turns` endpoint handles initial and subsequent teaching. No separate lesson-generation route existed to reuse.

Gemini receives a dedicated `system_instruction` and a structured JSON Schema derived from SegmentPlan and the existing drawing union. Application validation still enforces bounds, IDs/revisions, cue coverage/phrases, source provenance, ownership and student evidence. Remove only provider-irrelevant annotations/discriminators and translate oneOf/const to supported forms; do not hide commands in an unconstrained JSON string. Official [structured output](https://aistudio.google.com/docs/structured-output), [Interactions request](https://aistudio.google.com/api-reference/interactions-api/create-interaction) and [response](https://aistudio.google.com/api-reference/interactions-api) docs were consulted. Parse completed model-output steps, excluding thoughts/tool output; retain the earlier flat output envelope for compatibility. Preserve the existing revision header, timeout/transport bounds and one validation repair. Schema complexity/account compatibility require the opt-in live smoke test; mocks are not live evidence.

Keep the disclosed exact-answer binary-tree rubric, now with a visible zero-child leaf counterexample. Broader model learner updates require an explicit reply to a delivered tutor comprehension check, the current student message ID and a literal quote from that answer. Suspected misconceptions need descriptions. Apply an update only once per turn and only on delivery; retain evidence IDs and mark broader estimates `model_hypothesis`. These are revisable pedagogical estimates, not independently verified correctness or diagnoses. Tutor text, missing responses and language/proficiency labels alone cannot establish understanding. Alternative: continue accepting only two canned answers, or trust unrestricted model mastery claims. The former misses M2.1 adaptation; the latter lacks evidence boundaries.

Optional document context is bounded **caller-provided text**, scoped to the owning turn. Citations must match provided document/page/chunk triples; display them as provided sources. This proves provenance labels, not source authenticity or claim faithfulness. PDF parsing, retrieval, uploads and M6 infrastructure remain unimplemented. Without excerpts, citations are rejected.

Fixture geometry for binary search, the right triangle, TCP curves, the gradient analogy and the counterexample is authored through existing layout helpers. Layout intent is remapped with reserved IDs and validated against the projected snapshot, then committed with its segment. Raw model coordinates are validated, not silently repositioned or guaranteed free of overlaps. Narration/geometry demonstrate simplified concepts, not a TCP simulator or convergence proof.

Preserve omitted optional command fields through publication and response serialization. Expanding defaults would turn an omitted semantic update into explicit null, clearing object meaning during a geometry change. Regression evidence now exercises TCP graph updates followed by semantic highlighting, gradient movement and ID-preserving contextual turns.

No dependency, provider substitution, storage service, audio synthesis, STT, interruption scheduler or deployment was added. The exact next gate is live Gemini schema/quality verification using the explicit opt-in test and configured server-only key/model.

## D24 — Explicit narrated visual intent and bounded teaching-quality repair

Status: **implemented and verified with fixture/mocked/browser evidence, 2026-11-28; live quality comparison unavailable**.

Retain one Gemini planner and the M2.1 session/delivery pipeline. Add optional TeachingStep (concept, prerequisites, verbatim spoken visual-purpose span), teachingFocus and introducedConceptIds. Derive introduced coverage from acknowledged segments of the same lesson, not planned/queued work, and never equate tutor coverage with student mastery. Five small authored topic sequences provide deterministic prerequisite hints; unknown topics remain model-planned. This reuses existing turns/segments rather than adding an independent curriculum store or orchestrator.

Require model visual output to supply matching, ordered narration triggers and explicit purpose. The teacher prompt explains prerequisite order, why-to-draw language, incremental derivation, short labels, conversational multilingual speech and object reuse; context supplies topic-specific English academic terms and a single syntax example. Reject duplicate kind/label/role creations, paragraph-sized labels, equations over 160 code points, obvious speech markup and undelivered declared prerequisites. M1 command/snapshot behavior and limits are unchanged. Legacy teaching envelopes remain readable; fixture/local plans explicitly supply their authored intent/cues. Strict consumers must adopt the additive schema fields.

Replace generic repair text with sanitized validation code/path/hint, including unsupported actions and nonexistent references. Keep one feedback-guided regeneration under existing deadlines/transport limits, then fail safely. Do not echo raw provider/validation input in feedback. Alternatives: unconditional retries, silently guessed triggers or a second model judging/repairing each segment. Rejected because they obscure errors, weaken narration alignment or introduce orchestration/cost beyond the user's request.

Evaluate through actual session generation and delivery using eight safe authored questions. Frozen baseline/refined fixture reports isolate newly explicit purpose coverage and one long caption; all automated criteria improve from 0/8 to 8/8 complete cases, while existing sequence/reuse/cue checks remain passing. This is not a live-model quality score: credentials/model were absent, and semantic correctness/naturalness still need human review. The dataset carries separate visual/conceptual review criteria; mocked corruption tests prove repair behavior only. Evaluation CLI supports an explicitly selected live run without fixture fallback and emits criteria summaries rather than raw model/private content.

Affected contracts: additive TeachingStep/TeachingFocus plus completed-segment coverage fields in SegmentPlan, TeachingContext and matching Zod/versioned exports. See `docs/teaching-evaluation.md` and PROGRESS for actual results. No dependency, fine-tuning, multi-agent architecture, TTS/timeline scheduler or infrastructure was introduced.

## D25 - User-selected OpenRouter Nemotron teaching transport

Completion diagnostics follow-up (2026-11-30): reject all non-stop completions as before, but distinguish length, content_filter, tool_calls and error using allowlisted reason names. Missing/unrecognized reasons and malformed choice/message envelopes receive explicit safe failures. Include only a valid bounded integer completion-token count when supplied, never arbitrary upstream text/native metadata. A generic "truncated" message is insufficient evidence to raise budgets or introduce retries. The short-answer BFS report has no retained finish metadata, so its exact cause remains open. Request limits, model/reasoning settings, retry budget and public schemas are unchanged; tests prove a rejected partial completion makes exactly one transport call. See current PROGRESS and the [official response contract](https://openrouter.ai/docs/api/reference/overview).

Date: 2026-11-29. Status: accepted and implemented for the user's explicit request to use Nemotron 3.5 Lightning with an existing root `.env` OpenRouter key.

Use `TEACHING_PROVIDER=openrouter` by default and pin `OPENROUTER_MODEL=nvidia/nemotron-3.5-lightning`. Retain explicit Gemini selection for compatibility; fixture mode remains clearly labeled and keyless. Reuse the existing teaching prompt, canonical drawing schemas, validation/reducer preparation and one repair budget. There is no new SDK, infrastructure, browser key exposure, silent provider/model substitution or free-tier fallback.

OpenRouter receives bearer authentication and `response_format` JSON Schema with `provider.require_parameters=true`. Keep 25-second requests, a 256 KiB response cap, two real worker slots, existing turn deadlines/epochs, and reject incomplete/refused/error completions. HTTP failures become fixed actionable messages without echoing provider bodies. Optional reasoning is disabled: initial live requests produced incomplete output; disabling it produced completed structured text. Actual teaching tests then exposed missing cues, mismatched operation coverage and trigger phrases. Require cue/intent fields in the provider projection and add a complete canonical-command example with exact cue spans. These measures improve generation; all existing validators still decide publication. No triggers or IDs are guessed after generation.

Alternatives: replace the teaching/session system, silently use the free variant, automatically fall back to Gemini or weaken validation. Rejected because the user requested a specific provider/model and the existing protocol already covers the teaching/renderer boundary. Wire contracts and dependency locks are unchanged. Root `.env` credentials were read only by server settings and were not edited or logged.

Evidence: mocked provider selection/structured payload/error sanitization/repair tests, and an opt-in live first-segment service test passed. Broader multilingual quality and complete lesson evaluation remain open. See PROGRESS for final checks. Official sources consulted: [model](https://openrouter.ai/nvidia/nemotron-3.5-lightning), [structured output](https://openrouter.ai/docs/guides/features/structured-outputs), [reasoning controls](https://openrouter.ai/docs/guides/best-practices/reasoning-tokens), [error handling](https://openrouter.ai/docs/api/reference/errors-and-debugging).

## D26 - Compile the OpenRouter visual batch from one explicit spoken reason

Date: 2026-11-29. Status: accepted and implemented for the reported BFS validation failure; full BFS pedagogical acceptance remains open.

Actual live attempts showed repeated disagreement between model narration, purpose spans and cues, plus omitted creation metadata and conflicting completion fields. Prompt-only instructions and one generic regeneration were insufficient. Keep the existing teaching/session/renderer architecture and canonical protocol. Narrow only the OpenRouter generation schema: reuse canonical command definitions while requiring creation IDs/semantics, retaining lesson identity, and asking for one visual batch with one explicit spoken reason rather than duplicated cue strings. Compile that reason into narration when needed and a single batch cue with exact indices; then run all existing Pydantic, quality and scene/reducer validators. The reason is supplied by the model; the adapter supplies no educational facts, object references or timing estimates. Existing explicitly supplied full-plan cues must validate as supplied and are never overwritten.

Cap provider explanation at 299 code points and visual reason at the canonical 300, preserving the 600-code-point wire narration limit. Overlong/invalid output is rejected, never truncated. Repairs retain one bounded rejected candidate in the same request's assistant message, followed by sanitized code/path/hint and the unchanged committed context; candidate content is treated as untrusted data. Do not log, persist or return it to the browser. One repair, request/worker/turn bounds and no-execution policies remain unchanged. Final failure messages expose only a fixed validation category.

Pin OpenRouter's upstream to Fireworks for this same requested model and disable upstream fallback. [OpenRouter](https://openrouter.ai/docs/guides/features/structured-outputs) documents endpoint-dependent enforcement; [Fireworks](https://docs.fireworks.ai/structured-responses/structured-response-formatting) documents enforced schema generation with local references and composition. A safe live comparison confirmed Fireworks responses. Account/rate/outage errors remain explicit; no model, fixture or upstream fallback hides them.

Alternatives: weaken trigger/reference validation, fabricate missing intent after generation, increase unbounded retries, or change model. Rejected because they undermine teaching/synchronization contracts, hide faults or exceed the user-selected provider scope. This projection/compilation is local to OpenRouter; canonical JSON exports, browser Zod, legacy Gemini and fixture contracts are unchanged. Unit regressions and two final cold-start browser Ask/deliver checks pass; a live continuation rate limit and duplicate-visual rejection remain documented in PROGRESS. No full-lesson or multilingual quality claim follows from those checks.

## D27 - Classify teaching failures and keep model state rules out of generation guesses

Date: 2026-11-29. Status: implemented for the user's integration-repair request; full live teaching acceptance remains open.

Map known scene/session/reducer rejections to specific safe repair codes/paths/hints. Preserve those codes in the existing TeachingError.code string field and expose stage/path/attempt metadata in standard backend logs. Schema feedback uses canonical field names and error types, never raw offending values or unknown keys. Unexpected code errors stop as teaching_internal_error without spending a model repair; unknown validation failures stop as unclassified_validation. One repair remains the maximum for classified output errors. No logging of prompts, credentials, rejected candidates or student evidence is introduced. Wire fields and canonical JSON exports are unchanged; clients should treat the existing code field as an open string, as current Zod/Pydantic schemas do.

Narrow the OpenRouter generation projection to the actual turn state: no unprovided citations, unlinked/out-of-position learner updates, later lesson mutation, destructive model actions or over-budget commands. Require completion in the last segment. A real five-step BFS trial exposed a stale expectedRevision from model output. Do not ask the model to generate concurrency assertions: its projection allows only omitted/null expectedRevision, while the server's base-revision/epoch guards and the existing canonical reducer still validate any received explicit revision. Alternatives: remove incorrect revisions after generation, weaken scene validation or retry indefinitely. Rejected because they conceal faults or weaken state authority. Duplicate feedback now names an exact safe context path to the conflicting object, rather than merely saying to reuse something.

Allow explicit bounded provider/model IDs, upstream selection and reasoning mode in settings so candidates can be evaluated without editing code. Preserve defaults: nvidia/nemotron-3.5-lightning, Fireworks, reasoning disabled. Explicit auto upstream omits order but keeps require_parameters=true and allow_fallbacks=false. Explicit default reasoning omits that parameter for models with their own defaults. No automatic model, endpoint, JSON-mode or fixture fallback exists. Current root `.env` is unchanged. [OpenRouter provider routing](https://openrouter.ai/docs/guides/routing/provider-selection) informed request parameters.

Alternatives: blame the model from an undifferentiated invalid_plan, automatically change the user-selected model, or treat mocked tests as live-quality evidence. Rejected: actual live failures must distinguish application bugs from generated state mistakes. Offline regressions pass, but final live Nemotron browser continuation still fails duplicate_visual. A free Gemma comparison returned HTTP 404 under the strict settings; it is not a validated replacement. See PROGRESS for commands, counts and limitations. No new infrastructure, dependencies, agents, fine-tuning or audio features were added.

## D28 - Generic keyed visual intents compiled by the backend

Date: 2026-11-29. Status: implemented under the user's explicit request for an idempotent, general teaching-action compiler rather than a BFS-specific patch. Broader live pedagogical acceptance remains open.

The model now declares semantic operations over lesson-scoped keys: ensure_node/text/equation/plot, connect, highlight and traverse_graph. The server owns stable IDs, first placement, updates, endpoint geometry and canonical drawing commands. Same-key ensures are upserts on the existing object; kind/shape and connection identity cannot silently change. Explicit keys, rather than labels alone, define identity so independent examples can legitimately contain the same visible symbol. Unknown/deleted/conflicting keys reject safely. Different keys can still represent semantically unnecessary objects; this boundary does not claim to solve unrestricted semantic identity inference.

Use a private pure compiler and a session-local registry. Compilation and canonical reducer preview happen on copies of the committed full snapshot; the snapshot is a backend-only planner argument, not a fabricated journal or model prompt. Prepare reserves/remaps IDs using the existing path. Binding deltas publish with the ready segment and commit only under ordered delivery/epoch guards. Failed, expired or unplayed work never updates committed bindings. The model receives a compact committed catalog; it does not receive internal binding records or command journals. Existing explicit legacy plans, fixture mode and the Gemini adapter remain compatible.

The new provider projection removes raw operations/layout/object IDs and redundant isFinal. It retains one continuation status and one model-authored spoken visual reason; compilation produces the existing isFinal, exact narration cue and validated command batch. It prunes unused renderer schema definitions from the provider grammar. The browser's canonical Pydantic/Zod contracts and renderer remain unchanged; the new visual-actions.v1 JSON Schema is provider-only. Raw legacy input, when used through the retained compatibility path, still validates as supplied rather than being silently deduplicated.

Reuse canonical geometry/data validation, restricted arithmetic/KaTeX checks, data_bounds, reducer, semantics and layout metadata. The frontend TypeScript helpers are not importable into Python, so the small deterministic backend placement subset is checked by shared authored fixtures against the existing TypeScript inspector/renderer. No second frontend engine, graph-solver dependency or node-repositioning heuristic is introduced. Straight blocked connectors and full scenes fail explicitly.

Traversal facts are computed from supplied graph data for breadth-first and depth-first strategies, independent of topic strings. Queue/stack and visited displays reuse stable IDs; computed facts join the catalog only after delivery. This grounds selected graph actions without fine-tuning, agent orchestration or pretending arbitrary narration is mathematically verified. Current live model selection of those actions is not yet accepted.

Alternatives: more prompt-only retries, silently dropping duplicates or revisions, fuzzy label-based merges, BFS topic-name branches, or a new renderer/infrastructure. Rejected because they retain model ownership of state, hide identity errors, conflate distinct examples or exceed scope. Consequences: a bounded new internal action grammar and registry lifecycle require future partial-prefix reconciliation in M3/M4; no such audio behavior is claimed now. The registry is memory-only and expires with the session.

Evidence: 180 backend, 109 frontend and 15 browser fixture tests pass; shared output cases cover five diagram families and two traversal strategies. Live Nemotron completed a four-step service turn and a three-step browser turn ending at a comprehension check. This is not broad multilingual/pedagogical acceptance. See PROGRESS and docs/teaching-actions.md for checks, tradeoffs and limitations.

## D29 - Inherit existing connection identity; compare undirected endpoints symmetrically

Date: 2026-11-29. Status: implemented for the reported connection-key conflict.

An omitted directed flag previously defaulted to true even on an existing undirected edge. Tuple comparison also incorrectly treated undirected B-A as different from A-B. Requiring endpoint declarations for reuse made both mistakes more likely. Make the private Connect endpoint/direction fields optional: existing keys inherit omissions, while new keys require both endpoints and keep the previous directed-by-default behavior. Key-only reuse emits a highlight of the existing object. Undirected endpoint reversal preserves original IDs, geometry, layout and stored endpoint order.

Explicit direction changes or different endpoints under an existing key still reject. A directed reversal remains a different edge. Alternatives: silently ignore all conflicting declarations, rewrite the graph, or force the model to restate every field. Rejected because they hide incorrect lesson state or retain unnecessary duplication. The provider prompt/schema and repair hint now teach key-only reuse and fresh keys for genuinely different edges.

The private v1 grammar change is additive; old explicit declarations remain valid. Canonical browser contracts are unchanged. Three red/green reproductions and negative direction/default tests pass, together with the existing service/renderer fixtures. The exact reported runtime payload was not available, and no new live success is claimed. The user's non-reloading API remains running until their manual restart; in-memory sessions are not migrated. See PROGRESS for actual verification counts and remaining limitations.

## Updating decisions

Current review (2026-11-28): D22/D23/D24 record M2.1 runtime, provisional check-linked estimates and the visual-coherence policy/evaluation boundary. D19/D21 now have scripted text teaching/adaptation; spoken teaching, general adaptive assessment and memory PDF runtime remain future work. Proposed audio/playback APIs are not implemented services. See PROGRESS.md for evidence and the exact next task.

Add date, status, evidence, alternatives and consequences for significant changes. Link results from `PROGRESS.md` and revise affected protocol/roadmap/setup instructions. Preserve the difference between a user requirement and an implementation proposal.

## D30 - Own check progression and label fitting in the application

Date: 2026-11-30. Status: implemented for the reported repeated checks and clipped/unfocused diagrams; full generated lesson quality remains open.

Store the pending delivered check on the server and expose additive nullable pendingCheckId. The classroom uses that target automatically, exposes explicit separate-question intent, and suppresses obsolete answer buttons. Only ordered delivery consumes/supersedes a check or commits assessment. Explicit auto/answer requests opt into routing; legacy omitted intent remains compatible. Reject consumed/superseded check IDs. Require a quote-linked first-segment assessment for live answers and make learnerUpdate a root required property in the OpenRouter request schema, with evidence ID/short-answer quote constraints. Exact normalized repeated checks and unchanged continuations of introduced concepts get the existing single repair. Alternatives: infer answers only from text keywords, infer mastery from narration, leave a stale local reply ID, or accept repeated checks. Rejected because question intent and delivery state belong to the application, and evidence must come from the student.

Use a provider-specific visual-intent teaching policy rather than mixing canonical drawing-command instructions with later overrides. Prefix new generated keys by visual kind, while accepting delivered legacy keys for their original kind. Preserve canonical renderer payloads and the explicit Gemini path. Calculated graph previews and nextFacts are labelled prospective; no queued actions become committed context. New traversal states cannot skip prerequisites. No topic-name logic is added to the compiler.

Stop blanket highlighting on ensure/new-edge creation; explicit emphasis and current-traversal focus remain. Unchanged ensures/highlights generate no renderer operations. Mirror the renderer's bounded wrapping estimate for node-label fit, enlarge non-box label bounds, adjust right-triangle containment and add two-pixel SVG ink padding. Chromium ink measurements caught clipping missed by numeric estimates. Alternatives: reduce below the canonical font-size allowlist, silently truncate labels, shrink all content, or reposition existing geometry. Rejected to preserve legibility, identity and layout authority.

Affected contracts: additive SessionView field, additive Question intent, internal OpenRouter prompt/schema projection, compiler highlight behavior and compiled authored fixtures. The DrawingCommand union, dependencies, model selection, credentials, audio and infrastructure are unchanged. Strict schema mode still requires application validation; see [OpenRouter structured outputs](https://openrouter.ai/docs/guides/features/structured-outputs).

Evidence: authored interaction regressions span graph traversal, scheduling and geometry; browser tests verify automatic answer requests and actual label glyph bounds. The configured live model now passes an answer assessment against an explicitly authored graph/check. Fully generated BFS/DFS trials still fail contract/content checks and are not accepted as complete lessons. See PROGRESS and docs/teaching-evaluation.md for commands and limitations.

## D31 - Diagnose rejected output locally and compile bounded graph topology

Date: 2026-11-30. Status: graph execution verified live; pedagogical narration acceptance remains open.

Use explicit opt-in local rejected-plan diagnostics, not generic frontend hints, to identify the failing layer. Capture original output, compiled commands and full structured errors without request/history context or credentials. The live reproduction failed on duplicate visited-node creation into occupied cells, rather than the earlier unretained data error. Retain strict canonical validation and the one-repair ceiling.

Compile model-authored 3-5-node graph topology atomically through the existing visual compiler and bounded connector router. Reuse lesson binding publication and delivery guards; subsequent traversal states are deterministic. Capability detection maps BFS/DFS names to existing strategy parameters, with no authored example fallback. Alternatives: more prompt repairs, silently merging same-label nodes, changing bounds validators or rewriting the renderer. Rejected because they hide state mistakes or exceed this scoped fix. No dependencies, model change, synchronization rewrite or new infrastructure. Both live visual traversals complete; narrated DFS semantics still require correction. See PROGRESS for actual evidence and limitations.

## D32 - Separate local model selection from verified provider evidence

Date: 2026-11-30. Status: user-authorized Gemma model selection; live compatibility and quality unverified.

The user requested Gemma 4 31B in `.env`. The initial edit selected the standard paid `google/gemma-4-31b-it` and automatic upstream routing; the file was subsequently changed locally to `google/gemma-4-31b-it:free`. That historical handoff confirmed the free ID, upstream auto, reasoning disabled and diagnostics enabled. Later user-local selections supersede that snapshot: the authoritative continuation handoff and D35 now record the base ID without `:free`. Preserve the actual existing selection; do not restore an old value from this historical decision. No successful Gemma inference, endpoint eligibility or billing state has been established. Prior successful BFS/DFS visual evidence belongs to Nemotron/Fireworks, not Gemma. A historical Gemma HTTP 404 under earlier settings does not settle current compatibility.

Keep code/example defaults and strict validation unchanged. Runtime settings remain explicit overrides; never silently replace a free ID with a paid endpoint, change model on failure or equate HTTP/config success with accurate teaching. Alternatives: describe the old default as the current runtime, assume an unstated free/paid fallback, or carry Nemotron's results over to Gemma. Rejected because they obscure provenance and user spending choices. `.env`, credentials, raw diagnostics and local live artifacts remain ignored/untracked. See the independent-session PROGRESS handoff for unresolved narration errors and the exact next task.

## D33 - Bounded speech input feeds the existing editable teaching question

Date: 2026-11-30. Status: implemented for the explicitly requested M3 STT subset; mocked/synthetic-browser evidence, physical microphone/live Sarvam acceptance pending.

Use browser MediaRecorder and a same-origin `POST /api/voice/transcribe` rewrite to FastAPI. Send raw audio to the backend, avoiding multipart parsing and temporary upload files; the backend constructs Sarvam's documented multipart request. No Sarvam SDK is installed. Reuse locked httpx2 2.16.2 and promote it to a runtime dependency, retaining all resolved versions. Saaras v4 is the current documented default, with explicit legacy v3 compatibility. English/Hindi use transcribe with en-IN/hi-IN; Hinglish uses codemix with automatic language detection. These model modes are documented capability, not measured recognition quality. Official sources and exact contract are in docs/voice-input.md.

Check MIME/container signature and 2 MiB size, cap browser capture at 25 seconds, bound uploads/provider transport/concurrency and return sanitized failures. Audio remains in memory; provider credentials remain server-side. Pydantic provider validation and strict Pydantic/Zod `voice.v1` envelopes plus shared authored fixtures guard the new boundary. Existing teaching/body limits remain intact. Cancellation stops tracks, aborts upload and rejects late permission/transcript results using a local epoch; a previously accepted upstream request may still finish within its bound.

Show the recognized transcript and populate the editable question. Ask submits through the existing session/check lifecycle, with no new conversation store or automatic teaching turn. STT remains visibly live even when teaching is fixture-based, and absence of credentials returns an error rather than a fabricated transcript. Text fallback needs no speech service. Empty recognized text signals silence; no independent VAD or guarantee against provider hallucination is introduced.

Alternatives: browser-to-provider credentials, a second teaching endpoint/history, automatic transcript submission, WebSockets/batch jobs, a new SDK, multipart uploads with disk spooling, or an audio playback subsystem. Rejected because the requested short push-to-talk path fits existing REST/session ownership and requires neither new infrastructure nor tutor speech. Consequences: server-side duration/codec decoding remains Sarvam's responsibility, physical devices/live multilingual terminology still require review, and full M3 remains incomplete. M2 quality defects and current user model selection are unchanged.

## D34 - Timestamped segment synthesis with whole-step playback delivery

Date: 2026-11-30. Status: implemented for the requested M3 TTS subset; mocked service/frontend and synthetic-audio browser evidence; live account/voice/pronunciation acceptance pending.

Use ElevenLabs' documented `with-timestamps` REST endpoint and existing locked httpx2 transport. Keep original and normalized character alignments separate, validate parallel finite monotonic arrays, and reject missing original alignment rather than fabricate timing. Default Flash v2.5 supports language enforcement; explicit Multilingual v2 omits the unsupported language_code parameter. Voice/key/model/language live exclusively in backend settings. Versioned synthesis request/response schemas are additive; existing teaching/renderer schemas remain unchanged. Details and official references are in docs/voice-output.md.

One request synthesizes at most the existing 600-character narration. Bound upstream response, deadlines, concurrent work, audio size/duration and browser queue length. Reusable narration caching is disabled by default and additionally requires per-request opt-in; cache only in memory with voice/model/effective-language/text hash keys, LRU, TTL and byte/entry bounds. Do not cache classroom narration by default or log provider bodies, keys or audio. Provider errors/rate limits remain explicit, without retries or fixture fallback.

Preserve the existing text-delivery transaction: sequential playback acknowledges/displays each complete step after its media ended event, then consumes the next incrementally prepared segment. Pause/resume preserves current media; stop cancels loading/queue, revokes URLs and rejects stale callbacks. Session/turn/epoch change, expiry, pagehide and teardown stop playback. Autoplay rejection retains the clip for a direct user-gesture resume. Already delivered steps stay committed; stopped partial clips are replayable without drawing partial operations. No audio clock scheduler, character-to-drawing mapping or partial-prefix reconciliation is implemented.

Alternatives: generating an entire lesson before playback, acknowledging a segment before audio plays, independent estimated drawing timers, changing the teaching protocol, storing generated audio on disk, adding WebSockets/SDKs or silently using browser speech synthesis. Rejected because they add latency, weaken delivery semantics, hide provider provenance or exceed M3 scope. Consequences: visible drawing occurs after each complete narration rather than at precise spoken anchors; incremental generation may introduce gaps, and human multilingual/real-device review remains required before full M3 acceptance. No M4 work or configured teaching-model change follows from this task.

## D35 - Repair observed generation/configuration failures at their owning boundary

Date: 2026-11-30. Status: targeted implementation delivered; mocked recovery verified, live recovery/voice acceptance pending. This records existing stabilization work; the continuation handoff adds no feature.

Use a compact generic evolving-array example with stable cell keys, logical placement, in-cell pointer/range markers and explicit changed highlights. Restrict graph-start instructions to graphs. Identical ensures/highlights intentionally compile to no operations; retain `no_teaching_progress` rather than manufacture progress. Repair points to committed catalog/content/highlights and delivered concepts/objectives. Genuine narration-only clarification already exists in the architecture and is not a reason to hide repeated explanation.

Explicit placement remains a hard constraint. Captured eight-cell plans reused row-zero columns after 0–4; the sixth action collided correctly with the first cell, despite free lower rows. Keep existing 180×96 dimensions, margins, collision checks and object positions. Return the requested slot/dimensions and bounded safe alternatives from the private candidate scene, and teach distinct-slot wrapping. Do not silently reposition, enlarge the canvas or hardcode a binary-search lesson.

For the captured missing-description assessment failure, preserve exact quote/current message/check linkage and the one-repair limit. Repair `learnerUpdate.description` specifically: explain only a quote-supported suspected misconception or retract an unsupported suspicion. Add provider field-description guidance, not a new canonical schema or fabricated student evidence. Conditional schema enforcement remains a future compatibility decision; prompt compliance is not guaranteed. No dedicated failed-segment resume endpoint was added.

Separate provider failures from playback errors. An authored live TTS probe returned 402/payment_required; a later probe returned 404/voice_not_found, both without audio. Expose fixed actionable messages: 402/tts_payment_required, or application 502/tts_configuration_not_found for upstream 404. Do not log/echo raw provider bodies or automatically retry, change voices, upgrade billing or weaken validation. The earlier account/voice metadata probes returned 401, so exact account entitlement remains unverified. Correcting one configuration failure does not prove every provider prerequisite is resolved.

A fresh documentation-handoff Settings read selects `google/gemma-4-31b-it`, upstream auto, reasoning disabled, diagnostics enabled; this supersedes D32's older `:free` snapshot, without proving active-server settings, live compatibility or billing. The user reported Nemotron 3.5 Super VL testing, but stored diagnostics do not independently establish model provenance. Keep code/example defaults and actual local overrides unchanged. Never attribute historical Nemotron acceptance to the current Gemma selection.

Alternatives rejected: topic-specific lessons, extra model repairs, dropping invalid assessments, silently moving cells, masking account failures with demo audio or changing the configured model. Consequences: correctness/safety boundaries remain intact, while live model quality and account/voice access still require explicit evidence. See the authoritative PROGRESS handoff for fresh focused gates, historical browser/build results and the next task; no later milestone is authorized.
