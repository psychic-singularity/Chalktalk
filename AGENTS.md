# Repository instructions

ChalkTalk AI is a voice-first AI tutor with synchronized narration and a structured SVG whiteboard. This file governs future coding-agent work in this repository.

## Start every task

1. Inspect existing files, code, package manifests, tests, git status, and any more-specific `AGENTS.md` instructions. Do not assume the planned folder tree already exists or overwrite unrelated changes.
2. Read `PROJECT.md`, `ARCHITECTURE.md`, `ROADMAP.md`, `PROGRESS.md`, and `DECISIONS.md`. Consult current official documentation for the framework/provider APIs relevant to the requested change.
3. Identify the milestone requested by the user. Implement only that milestone or explicitly requested subset. Do not automatically proceed to the next milestone or substitute roadmap work for the user's request.
4. Check prerequisites and existing implementations before adding dependencies. Document missing credentials or unresolved compatibility; do not claim a provider integration works without evidence.

M0 initialization and M1 whiteboard are implemented. M2 text teaching remains partial: fixture acceptance and Nemotron live visual traversal evidence exist, but narration correctness remains open. M3 speech input and timestamped segment TTS/sequential playback are implemented with mocked/synthetic-browser evidence; live Sarvam/ElevenLabs quality remains unverified. M4 aligned timeline generation, media-clock scheduling, progressive strokes and current-segment snapshot seeking are implemented with mocked/silent-browser acceptance. Normal steps commit after narration ends; M5 now reconciles registered applied prefixes/heard text on push-to-talk interruption and supports fresh-turn resume, with controlled acceptance. Live device quality and persistent refresh recovery remain open. Nemotron is the code default (D25); model overrides remain explicit and historical Gemma evidence is in D32. Read the current handoff at the top of PROGRESS.md for settings, exact evidence and the next task. Work remains limited to the user-requested milestone or subset; do not start later milestones automatically. Provider provisioning and deployment are not part of M1.

## Required stack

- Frontend: Next.js, TypeScript, Tailwind CSS, Zustand.
- Backend: FastAPI, Python, Pydantic.
- Whiteboard: custom SVG renderer; KaTeX for mathematical content.
- Providers: configurable OpenRouter structured outputs (Nemotron code default, D25; local model override, D32), optional explicit legacy Gemini, Sarvam AI STT, ElevenLabs timestamped TTS.
- Documents: PyMuPDF and session-scoped in-memory retrieval for the hackathon MVP. Qdrant, embedding infrastructure, authentication and persistent user databases are deferred by the product refinement (see DECISIONS.md).
- Browser contracts: Zod validation, aligned with Pydantic protocol schemas.

Do not substitute a different stack without an explicit decision and user authorization when it changes the required stack. Preserve the versions selected in manifests/lockfiles unless an intentional dependency change is needed and verified.

## Architectural invariants

- Never execute LLM-generated code, scripts, HTML, raw SVG, or unrestricted expressions. Plotting uses only the bounded arithmetic grammar in `docs/whiteboard.md`; simulations use an allowlist. KaTeX-generated trusted-library output is distinct from raw model markup.
- Every board object has a session-persistent unique ID. Preserve IDs on updates, never reuse deleted IDs, and track author/source and revisions.
- Relevant teaching objects need semantic labels/roles and validated optional relationships; preserve them through existing commands/snapshots. Adaptive evidence/misconception tracking is core planned M2–M5 work, not implemented by the metadata-readiness task.
- Use `docs/diagram-layout.md` helpers for structured spacing/groups/connectors. Group membership alone never declares overlap intentional; use contained-label relations or explicit reasoned pairs. Layout plans compile to existing commands; do not silently reposition raw commands.
- Audio playback time is the synchronization authority. Resolve drawing anchors from actual TTS alignment; no independent drawing timers or text-length timing estimates.
- Short independently playable segments allow low latency. Future segments are prepared incrementally, not all awaited before first playback.
- Interruption immediately stops local audio and pending events, preserves applied board operations, then reconciles the applied prefix with the server. Reject stale work using turn IDs and session epochs.
- Server session state is authoritative. Zustand owns UI/playback state and the optimistic rendered board, not a second independent conversation history.
- Keep secrets, provider calls, PDF parsing, retrieval, and validation on the backend. Keep timing and rendering in the browser.
- Start with REST and bounded polling. Introduce WebSockets only for a measured need and record the reason.
- Prefer deterministic geometry, graph sampling, calculations, and simulation physics. Generated text does not establish mathematical correctness.
- Keep a labeled fixture mode working without paid services. Never silently present fixture output as live generation.

## Implementation and verification

- Build small vertical slices. Use explicit types, bounded inputs, cancellation, timeouts, and actionable error states.
- Validate provider output with Pydantic and network payloads with Zod. Keep a versioned JSON Schema and shared valid/invalid fixtures to detect Python/TypeScript drift.
- Run tests relevant to the change and the available project checks. Protocol, renderer reducers, timing, cancellation races, session revisions, and RAG isolation need meaningful automated tests. Use actual browser/device checks for capture, playback policy, scripts, and audio alignment.
- Never claim a test passed if it was not run. Record command, result, and unverified dependencies. Keep acceptance evidence separate from implementation status.
- Update `PROGRESS.md` after every milestone task with delivered behavior, checks, limitations, blockers, and one exact next task.
- Record significant architectural changes in `DECISIONS.md`, including alternatives, reasoning, status, consequences, and affected contracts. Update other documents when scope or behavior changes.
- Do not commit secrets, uploaded PDFs, student recordings, generated audio, runtime databases, or personal conversation histories. Use safe fixtures with known provenance.
- Do not add production infrastructure, broad refactors, or unrelated features to satisfy a speculative future requirement. Deployment and external publication require the applicable user authorization.

## Completion

A milestone is complete only when its exit criteria are demonstrated and documentation matches the code. Explain partial completion candidly. M0/M1 are verified. M2 text fixture acceptance is verified; OpenRouter first-segment live compatibility is verified, while broad multilingual lesson quality remains open. M3 speech input and TTS/playback have mocked/synthetic-device evidence; live recognition, synthesis quality and physical-device acceptance remain pending. M4 core synchronization has mocked-clock and silent-browser acceptance; live spoken-phrase accuracy remains unverified. The requested M5 push-to-talk/reconciliation/resume slice has controlled regression proof. Refresh recovery, live core teaching quality and M6–M9 remain future work.
