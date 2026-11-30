# Implementation roadmap

Latest scoped task: contextual doubt duplication/prefix correction (D41). Controlled BFS planner/session tests and voice/text/playback regressions pass; current PROGRESS records results. Next is one live BFS interruption check with safe trace IDs, preserving the prior UI polish and unresolved live/audio limits. No new milestone or architecture rewrite.

Current explicitly requested follow-up: hackathon UI/diagram polish (D40), with board-first desktop layout, responsive controls, shared renderer improvements and deterministic placement changes. This supersedes the immediate diagnosis-only continuation below, while retaining its unresolved provider/live-quality limits. No new milestone/infrastructure was started. Current acceptance and exact next task are at the top of PROGRESS.

Updated: 2026-11-30. M0/M1, layout and semantic readiness are verified. M2 text teaching and M3 speech input/timestamped TTS/sequential playback are implemented to their scoped boundaries. Live teaching quality and voice acceptance remain open. Historical provider probes failed, later user feedback reports usable playback, and the measured 0.145 ms metadata rejection is corrected by D39; live replay remains pending. M4 core synchronization is implemented with synthetic acceptance; M5 requested interruption/resume behavior now has controlled acceptance; refresh recovery/live core quality and M6–M9 remain future work. Implement only the requested subset; dependency order is not automatic authorization. The authoritative continuation handoff is at the top of PROGRESS.md; older checkpoints below are history.

Current continuation: M5 push-to-talk interruption/resume passes controlled API/frontend/browser gates. See D38, docs/sessions.md and current PROGRESS. A repeat generic playback rejection after D39 remains undiagnosed; cause-specific visible duration/timing diagnostics are implemented. Capture the next error before changing tolerance; verify the serving frontend if old wording persists. Live physical-device and multilingual acceptance remain open. Do not start later milestones automatically.

The subsequent BFS/check-answer OpenRouter completion rejection also needs a new reason/token-count capture after backend restart. Generic "truncated" wording previously covered every abnormal finish; cause-specific completion errors now preserve this distinction without increasing budgets or retrying paid requests. This is the immediate continuation task; no model switch or M6 work is authorized by the failure.

## M0 — Project initialization

Status: **complete**. Delivered Next.js/TypeScript/Tailwind/Zustand dependency setup, minimal classroom, FastAPI health, root environment loading, environment-based CORS, same-origin rewrite, version lockfiles, lint/format tools, unit/contract/browser tests, and all planned placeholder directories. `PROGRESS.md` records exact checks and results. Live provider feasibility remains explicitly unverified and is not required for this provider-free scaffold.

Dependencies: explicit implementation request. No paid provider access is needed for a fixture scaffold.

Tasks:

- Inspect repository/environment and select supported Node/Python/package-manager versions; record and lock dependency versions.
- Scaffold Next.js/TypeScript/Tailwind/Zustand frontend and FastAPI/Pydantic backend using the planned layout.
- Establish API proxy, `/health`, safe environment examples, fixture/live configuration, formatting/type/lint/test commands and ignored runtime directories.
- Establish canonical protocol schema export, Zod parity strategy and shared fixtures; create only minimal health/UI scaffolding, not later milestone functionality.
- Record provider feasibility checklist: account/model/voice access, Gemini schema subset, recording codec, ElevenLabs original/normalized alignment, Devanagari index mapping and audio duration probe. Select versions/tools from evidence; do not call live services unless authorized/credentials available.

Acceptance: frontend and backend start from documented commands; health and a frontend smoke check pass; schema parity check exists; fixture mode needs no secrets; no secrets are in browser bundles/version control. Record unavailable provider evidence as unresolved, not a successful integration.

## M1 — Whiteboard engine

Follow-up complete: lightweight layout system with painted bounds, collision/containment checks, intentional-overlap metadata, flat grouping, row/column/alignment/fit helpers and labeled boundary connectors. Five layout examples and diagnostics are available in the development playground. Existing commands are preserved; optional snapshot metadata is validated/pruned in both languages. Verification and limitations are in `PROGRESS.md` and `docs/diagram-layout.md`.

Status: **complete**. All 13 requested drawing commands are validated with Zod and Pydantic; isolated Zustand stores support IDs, revisions, atomic mutations, tombstones and snapshot restore. SVG supports pan/zoom, responsive scaling, progressive strokes, text, KaTeX and restricted function plotting. Development-only examples cover Pythagoras, binary search and a neural network. Shared Python/TypeScript replay fixtures, unit/browser tests and production gating pass. Details and evidence: `docs/whiteboard.md`, `PROGRESS.md`.

Dependencies: M0.

Tasks: discriminated commands/object models, object IDs/revisions/tombstones, pure reducers in Python/TypeScript, SVG primitives, KaTeX equations, restricted arithmetic parsing and deterministic graph sampling, styles and bounds. Add three diagram examples, ID-addressed edits, pan/zoom, responsive viewport, progressive animations and bundled Latin/Devanagari fonts. M8 retains pointer object selection/freehand capture; these are not M1 input tools.

Acceptance: JSON fixtures render all requested primitives and diagrams; stroke animations work and respect reduced motion; existing IDs can be modified; delete prevents reuse and clear respects scope; malformed commands/equations fail safely; state serializes/restores atomically; shared reducer snapshots agree across languages; development playground is unavailable in production. Student capture, LLM and voice remain unimplemented. Covers F04 foundation.

## Readiness refinement after Prompt 1.2

Status: **implemented, scoped to metadata/serialization and planning**. Reused IDs, geometry/order, source attribution, revisions, layout relationships and existing snapshots. Added optional semantic label/role/relationships through create/update commands and matching schemas; valid meaning survives serialization, and deletion prunes stale references. No renderer/layout rewrite, LLM integration, voice feature or adaptive runtime was added. PROGRESS records regression evidence.

## M2 — Incremental bilingual adaptive teaching engine

### Original M2.1 alignment — historical checkpoints

Historical D31 checkpoint: M2 remained partial. Nemotron completed generated visual traversals; narrated state/DFS frontier order was still incorrect. At that point local `.env` selected Gemma 4 31B `:free`. This is superseded by the fresh configuration snapshot and current task at the top of PROGRESS.md; do not restore historical settings. Code defaults remain Nemotron. Historical evidence below is not current full-suite or model-quality acceptance.

D31: bounded semantic graph compilation now completes live BFS/DFS visual traversals with stable IDs and validated highlighting. Narration/frame agreement still fails human review, so M2 teaching acceptance remains open. Local rejected-plan diagnostics are opt-in; see PROGRESS.

Historical D30 follow-up: answer lifecycle, current-check UI routing, evidence-required answer generation, bounded repeated-check repair and measured SVG label fitting are implemented. Offline/browser regressions pass. A live answer against a disclosed authored graph/check passes; fully generated BFS/DFS conversations still fail quality/contract checks. M2 live acceptance remains open. The next task is two complete generated graph lessons and answer continuations with correct computed steps, object reuse and no repeated checks; M3 was unstarted at that historical checkpoint; current M3 status is above.

Visual-coherence follow-up implemented: explicit narrated visual purpose, delivery-derived prerequisite coverage, topic-specific terminology and actionable bounded repair. Eight authored evaluation questions now pass all automated fixture criteria; the baseline lacked explicit purpose coverage and contained one long board label. Existing visual-order/reuse checks already passed. This is fixture/mocked evidence, not a live-model quality comparison. See `docs/teaching-evaluation.md`, D24 and the current PROGRESS section. Exact next gate is full OpenRouter Nemotron lesson evaluation and human multilingual/conceptual review; no M3 work is authorized by this refinement.

Status: **M2.1 implementation delivered; mocked/fixture/browser acceptance verified; OpenRouter first-segment live smoke and browser rendering verified; broad live quality pending**. Existing session/turn/delivery endpoints now expose lesson identity, topic/objectives/optional outline, narration/phrase cues, validated existing drawing commands, source/object references, optional checks/understanding updates and continuation. Typed teaching context includes the committed rendered scene, acknowledged segments, conversation, proficiency/preferences and optional provided excerpts. OpenRouter reuses the dedicated teacher instruction, direct structured command schema and one repair; Gemini is retained as an explicit legacy choice.

All seven user-requested scenarios have mocked/API evidence; binary search, stepwise Pythagoras, TCP graph updates and gradient-descent analogy additionally pass browser rendering journeys. Contextual turns and semantic highlighting preserve existing IDs. Student check replies support quote-linked, explicitly provisional model assessments alongside the disclosed visual binary-tree counterexample rubric. See PROGRESS and D23 for evidence, compatibility and limitations. No audio synthesis, scheduling or new infrastructure was added.

Historical M2 next gate: full multilingual/scenario lesson quality review using the selected OpenRouter model. A first-segment live smoke and browser-rendered action passed; this does not establish complete lesson acceptance. M3 was unstarted at that historical checkpoint; current M3 status is above. The earlier M2 checkpoint below is retained for historical scope.

### Historical narrower M2 checkpoint

The following checkpoint predates D25; its Gemini credential gate is superseded by the selected OpenRouter adapter and verification above.

Status: **implementation delivered; fixture acceptance verified; live provider verification pending**. Implemented bounded in-memory REST sessions, preferences, questions/status and ordered text-delivery acknowledgement; one next segment at a time; committed/projected state; reserved stable IDs; validated plans; Pydantic/Zod/versioned schemas and shared fixtures. A Gemini REST adapter has bounded repair, transport/coordinator timeouts and sanitized failures. No dependency changes.

The classroom labels Demo/Live, offers binary tree/Pythagoras, and discloses the exact scripted student answers. Tests demonstrate all three reference examples, ambiguity/invalid hierarchy protection, protected ownership, and a suspected misconception revised to dismissed with retained student evidence. The same deterministic check rubric gates updates in live mode; arbitrary provider claims cannot establish mastery. Reference intents are an explicit English vocabulary; general multilingual intent parsing is not implemented. Tree fixture geometry is authored through existing layout helpers.

`PROGRESS.md` records actual checks. **Remaining M2 evidence: configure an account-supported Gemini model/key and verify its structured-output transport and Hindi/Hinglish/English plans.** Both configuration values are currently absent. Mock transport checks establish adapter behavior, not account compatibility or teaching quality. Do this verification before claiming the live portion complete or starting M3; no speech/audio/PDF work was added.

Dependencies: completed whiteboard/layout/semantic foundation; explicit M2 request. Fixture development needs no keys; live verification requires Gemini access.

Tasks:

- Build a bounded in-memory session/turn foundation and REST text-question/status APIs; keep authoritative committed vs projected board state distinct.
- Build fixture and Gemini structured-output adapters with one bounded repair, timeouts and sanitized failures. Do not implement STT/TTS yet.
- Generate the next short narration/drawing segment from delivered context and a small outline; prepare only a bounded lead, not an entire detailed lesson.
- Include semantic label/role on relevant teaching objects; reserve IDs before publication and validate relationships/references against active/projected state.
- Add bounded text-intent/reference resolution for spatial (“left node”), ordinal (“second equation”) and topology (“right subtree”) requests. Clarify ties/unknowns; enumerate and validate destructive targets before commands.
- Add core session-local concept evidence: demonstrated understanding, weak concepts and suspected misconceptions, linked to student/check message IDs. Update only from evidence and use it to adapt/check subsequent segments.
- Apply bilingual scaffolding: Hindi/Hinglish explanations with English academic terminology retained. Persist language/caption/pace preferences as planned session data.
- Clearly label fixture lessons and scripted adaptive branches; arbitrary unsupported demo questions receive honest limitations.

Acceptance: a text question produces incremental valid plans; the three reference examples resolve known IDs or clarify ambiguity; a scripted misconception triggers targeted remediation and can later be revised using new evidence. Existing board identity remains intact. Fixture mode uses no secrets and is visibly distinct from live output. No claim of spoken/synchronized tutoring before M3/M4.

## M3 — Multilingual voice and accessibility pipeline

Current status: speech-input implementation is delivered (the user reports M3.1 complete); timestamped TTS and sequential controls have mocked/synthetic-browser evidence. Whole steps are delivered after narration ends. Live STT quality, usable TTS voice/account access and pronunciation/alignment/device acceptance remain open. M4 now adds current-segment captions and Unicode anchor mapping. Pace controls, natural voice-command execution and keyless spoken sample audio remain open. M3 exit criteria below remain targets, not completed claims. See docs/voice-input.md, docs/voice-output.md and PROGRESS.

Dependencies: M2; Sarvam/ElevenLabs choices and credentials for live checks.

Tasks: bounded recording/transcription review, text fallback, Hindi/Hinglish/English modes, timestamped speech, decoded duration, Unicode/original-normalized alignment mapping, captions and adjustable playback pace. Add natural spoken command intents (pause/resume, slower/faster, language change, diagram references) as validated bounded actions, not code. Their turn-safe execution is completed with M5.

Create a visibly labeled keyless audio/transcript fixture path with known provenance. Prerecorded/demo transcription is not presented as live recognition.

Acceptance: curated multilingual utterances transcribe/synthesize with reviewed terminology and pronunciation; captions match narration; pace controls work on the demo device; denied permission/invalid media/failed providers recover. Keyless sample audio works without secret APIs. No synchronized drawing claim until M4.

## M4 — Audio-driven synchronization

Status: **requested M4 engine implemented; core mocked-clock tests and twenty-event foreground silent-browser gate pass**. Timeline generation, independent scheduling/execution/rendering, progressive audio-time strokes, current-segment seeking, cancellation and resource cleanup are executable. The authored circle demo supports configured live TTS and a separately labeled keyless silent timing fixture. See [synchronization](docs/synchronization.md) and current PROGRESS for exact commands and measured dispatch error. Live semantic/voice quality and live first-playable-segment latency P50/P95 remain unverified; controlled fixture distributions are recorded in D37; this does not complete M2/M3 provider-quality acceptance or M5 reconciliation.

Dependencies: M1–M3.

Tasks: resolve phrase anchors against actual TTS alignment, stable event sequence, media-clock scheduler, bounded segment polling/preload, captions, pace-safe progress and playback acknowledgements. Adapt the existing cosmetic stroke/reveal driver; preserve deterministic rendering.

Acceptance: at least 20 foreground fixture events dispatch within 150 ms of media timestamps; pause, buffering, rate changes and resume do not advance an independent drawing clock or duplicate operations. First segment plays while later generation is pending. Measure latency P50/P95 against the provisional 8-second target.

## M5 — Interruption safety and contextual adaptive sessions

Status: **the user-requested push-to-talk session/interruption/resume slice is implemented with controlled acceptance**. Registered alignment/timeline cursors commit applied prefixes and heard history, preserve IDs/bindings and reject stale turns; local cancellation, explicit states and fresh-turn resume are tested during LLM/TTS/audio/drawing and rapid repeated capture. The TCP cwnd question/resume demo passes. See [sessions](docs/sessions.md), D38 and current PROGRESS for counts and local pause-call measurements. This does not close M2/M3 live quality, general bilingual/adaptive acceptance or persistent/refresh recovery; the broader core gate below remains a target until those dependencies are demonstrated. Do not start M6 automatically.

Dependencies: M4; extends the minimal M2 in-memory session foundation.

Tasks: immediate local stop, applied-prefix reconciliation, per-session locks, turn IDs/epochs, stale-completion guards, idempotent mutations, delivered history, contextual doubts, refresh/expiry and evidence continuity. Preferences/voice commands must be applied through the active-turn rules. Interrupted unseen content never becomes learner evidence or committed board state.

Acceptance: tests interrupt before first audio, mid-segment, during synthesis, at transition and with acknowledgement/network responses in flight. Completed objects and learner evidence survive; unplayed operations do not commit; old turn results cannot resume playback. Demonstrate a bilingual doubt referencing an existing object and a misconception-aware follow-up. This is the **core teaching gate**.

## M6 — Session-scoped lecture PDF grounding

Dependencies: reliable M5 core and PyMuPDF; **no Qdrant or application database**.

Tasks: bounded upload/extraction in a worker, page-aware chunks in a session-owned in-memory index, explicit document filters, simple ranked text retrieval, citation validation/display, deletion/expiry cleanup. Normalize Hindi/Hinglish queries to English academic terms using the session glossary/query-expansion strategy. Choose in-memory embeddings only if tests establish a need; do not add an embedding service/database by default.

Acceptance: two safe text PDFs support cited known answers and at least one Hindi/Hinglish question over English material. Insufficient evidence is disclosed; another session's material cannot appear. Unsupported/scanned/encrypted files fail clearly. Uploaded temporary files are removed after extraction; in-memory chunks disappear on deletion/expiry/restart. Measure memory/latency. M6 remains part of the hackathon MVP after the core teaching gate.

## M7 — Interactive simulations (optional, deferred until core reliability)

Dependencies: reliable M5 core and explicit request. Not required for the MVP gate.

Retain the registered deterministic projectile-motion proposal and bounded controls. No generated simulation code. If requested, verify known calculations and ensure parameter changes follow interruption/revision rules.

## M8 — Student whiteboard interaction / assessment (deferred)

Advanced drawing/handwriting assessment is outside the hackathon MVP. Preserve the existing author/ID boundary. Basic pen/selection or constrained feedback may be scoped separately after the core is reliable; vision-model assessment, general recognition and persistent student profiles are not prerequisites.

## M9 — Accessibility, testing, demo and authorized deployment

Dependencies: M2–M6 MVP scope; optional M7/M8 do not block release.

Tasks: keyboard/caption/language/pace audit, regression/race tests, bilingual terminology and adaptive-evidence review, latency/cost measurements, clean-checkout setup, explicit demonstration/live modes, session retention/privacy checks and demo rehearsal. Select hosting/spending/access controls before any authorized publication; do not introduce authentication/databases as default hackathon work.

Acceptance: applicable PROJECT criteria pass with recorded evidence. A secret-free scripted teaching demo is reproducible, labeled and pedagogically reviewed. Live provider claims have actual evidence. Production exposure/access is an explicit decision; deployment remains unperformed unless authorized.

## Delivery discipline

Protect incremental teaching, conceptual scaffolding, evidence-based adaptation, reference safety and cancellation before optional polish/simulations. Keep deterministic fixtures operational; never silently substitute them for live generation. Use REST until measured streaming needs justify a change. Defer Qdrant, authentication, persistent user databases, distributed queues, OCR and complex assessment. Implement only the requested task/milestone.
