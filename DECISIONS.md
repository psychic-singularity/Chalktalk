# Architectural decisions

Updated: 2026-11-28. **Accepted** means a user requirement; **proposed** is the default design to implement and validate; **implemented** has milestone evidence in `PROGRESS.md`; **open** requires evidence/selection. The earlier Node/Canvas/whole-lesson proposal is superseded by this specification. Provider integrations remain unverified.

## D01 — Required stack

Status: **accepted**.

Next.js, TypeScript, Tailwind, Zustand, FastAPI/Python, custom SVG, Gemini structured outputs, Sarvam STT, ElevenLabs timestamped TTS, KaTeX, PyMuPDF, Qdrant, Pydantic and Zod are explicit user choices. Do not substitute earlier React/Vite/Express/Canvas proposals. Exact versions/models/voices remain open.

Reasoning: adhere to the requested product/tooling direction. Consequence: Python/TypeScript validation and board reducers require contract parity tests; the selected stack adds multilingual/audio integration risk that fixtures alone cannot resolve.

## D02 — Core MVP and extensions

Status: **proposed**.

M0–M5 form the first reliable voice/synchronization/interruption demo. M6–M8 retain the required PDF, simulation and student-work features as explicit extensions; M9 is release hardening. Alternative: build every feature shallowly in parallel. Rejected because state/timing correctness underpins every extension.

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

Use polling, per-session locks and a bounded in-process coordinator on one FastAPI worker. Sessions expire after 60 minutes idle. Qdrant arrives for retrieval only. Alternatives: WebSockets, Redis/Celery and durable application database. Deferred until latency, hosting or durability demonstrates need.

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

Status: **accepted tools; proposed pipeline; embedding model open before M6**.

Use PyMuPDF for text extraction and Qdrant for page-aware, session-scoped retrieval. Choose multilingual embedding provider/model, dimensions and version; validate Hindi/English retrieval and budget. Alternative: send entire PDFs to every question or introduce an orchestration framework. Rejected for context size, cost and unnecessary complexity.

Consequence: scanned PDFs and visual diagram extraction are unsupported initially. Citation validation checks retrieved provenance; content faithfulness still needs evaluation. Confirm PyMuPDF licensing suitability for intended distribution during setup/release review.

## D11 — Simulation registry

Status: **accepted deterministic/no-code constraint; proposed first example**.

First simulation is projectile motion without drag. Fixed-step animation and analytical/reference calculations use bounded parameters. LLM selects a registered type and values. Alternative: generated simulation source or an arbitrary expression language. Rejected because execution safety and correctness are harder than a narrow useful demo.

Consequence: new simulations require implementation/tests; simulation controls interrupt active teaching to avoid context races.

## D12 — Student drawing interpretation

Status: **accepted interaction requirement; interpretation open before M8**.

Capture persistent attributed strokes with whole-stroke erasure and selection. Provide deterministic feedback for constrained tasks first. Decide whether broader feedback needs a vision-capable Gemini configuration and safe rasterization; budget, image format and evaluation fixtures remain unresolved.

Alternative: claim general handwriting/math recognition from raw stroke coordinates. Rejected as unverified. The UI must state supported feedback scope and express uncertainty for unsupported work.

## D13 — Deployment, access, spending and durability

Status: **open before deployment**, local controlled demo is proposed.

Choose hosting, HTTPS/proxy strategy, writable audio storage, Qdrant lifecycle, spend cap, retention expectations and any authentication. A local single-process design cannot simply be moved to multiple ephemeral workers. No deployment/publication is authorized by this documentation task.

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

## Updating decisions

Add date, status, evidence, alternatives and consequences for significant changes. Link results from `PROGRESS.md` and revise affected protocol/roadmap/setup instructions. Preserve the difference between a user requirement and an implementation proposal.
