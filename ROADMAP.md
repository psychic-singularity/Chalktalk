# Implementation roadmap

Updated: 2026-11-28. M0 and M1 are implemented and verified; M2–M9 have not started. Implement only the milestone requested by the user; dependency order is a plan, not automatic authorization.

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

## M2 — AI teaching engine

Dependencies: M1 and Gemini credentials for live validation.

Tasks: structured segment planning, prompt/context construction, local alias-to-ID reservation, operation-sequence validation against projected board, turn coordinator skeleton, fixture planner, one bounded repair and provider error normalization. Add REST session/turn status contracts needed for text-driven planning.

Acceptance: a text question produces incremental validated segment plans with stable object references and a final marker; malformed/unknown operations never publish; existing-object questions preserve IDs; provider timeout/error is visible. Plans can be inspected/rendered manually in developer fixtures; do not claim synchronized teaching before M4. Covers F02 foundation.

## M3 — Voice pipeline

Dependencies: M2, Sarvam and ElevenLabs credentials/model/voice selection.

Tasks: bounded microphone capture, transcription review, text fallback, language modes, timestamped speech adapter, playable audio routes/ranges, duration inspection and original/normalized alignment mapping. Validate Unicode code-point indexing and bounded cleanup. Keep provider calls server-side.

Acceptance: English, Hindi and Hinglish sample questions transcribe and synthesize audibly; returned alignments map to the submitted text or fail explicitly; audio has verified MIME/duration; unsupported codecs/denied permission/silence recover through text. Uploaded audio is removed on every terminal path. No synchronized drawing claim yet. Covers F01/F07 foundation.

## M4 — Synchronization engine

Dependencies: M1–M3.

Tasks: compile phrase anchors, stable event sequence, active-audio scheduler, incremental ready-segment polling, two-segment lead bound, preload/buffering controls, transcript progression and playback acknowledgements. Test zero-time/equal-time events, pause/resume, end flush, late frames, background return and audio failure.

Acceptance: at least 20 fixture events dispatch within 150 ms of scheduled media time in a foreground tab; semantic review passes curated live lessons; no duplicate ops after pause/retry; first segment can play while later generation remains pending. Measure first-segment P50/P95 and compare with provisional 8-second target, rather than asserting it. Covers F03/F11.

## M5 — Interruptions and session management

Dependencies: M4.

Tasks: immediate local stop, applied-prefix cursor reconciliation, per-session locks, epoch cancellation, stale response guards, idempotent mutations, history of delivered speech, contextual doubts, refresh recovery, conflicts and idle expiry. Recording gesture interrupts; continuous hands-free VAD remains deferred.

Acceptance: F05/F06 pass. Test interrupts before first segment, mid-segment, at a segment boundary, during synthesis, while acknowledgement is in flight, and after a delayed network response. Applied objects remain; unplayed creates/updates/deletes never commit; repeating an interrupt is safe. Refresh shows canonical state. Three curated end-to-end questions per language pass with evidence. This is the core hackathon MVP gate, not completion of M6–M8.

## M6 — PDF RAG pipeline

Dependencies: M5, embedding-model/dimension decision, Qdrant availability.

Tasks: upload limits, bounded PyMuPDF extraction, page-aware chunking, embedding adapter, indexing status, scoped retrieval, citation validation/display, document deletion and expiry cleanup. Distinguish text PDFs from scans/encrypted documents; no silent OCR assumption.

Acceptance: two safe lecture PDFs index and answer known questions with correct page citations; irrelevant questions disclose insufficient evidence; session/document filters prevent cross-session retrieval; malformed/oversized/scanned/encrypted files fail clearly; deletion removes vectors/files. Covers F08.

## M7 — Interactive simulations

Dependencies: M5; M6 is not technically required, but remain within the requested milestone.

Tasks: allowlisted simulation schema/registry, projectile-motion implementation, deterministic equations and fixed-step animation, bounded sliders, board-revision integration, explicit narration interruption on parameter changes.

Acceptance: known trajectory values match reference calculations; same parameters yield same trajectory; invalid parameters and unknown simulation types are rejected; changing a slider cannot race with old tutor drawings. No generated source/expression evaluation. Covers F09.

## M8 — Student whiteboard interaction

Dependencies: M5/M1; M7 only when feedback targets simulation state.

Tasks: pointer pen capture, point simplification/limits, stable student IDs, whole-stroke eraser, selection, canonical board commit, feedback turns and a clearly bounded interpretation approach. Choose/document any vision adapter before using it.

Acceptance: strokes/erasures persist through a doubt; tutor cannot overwrite student work without action; feedback references selected IDs and lesson context; constrained plotted-point task receives deterministic assessment. Unsupported freehand recognition is disclosed. Tests cover revision conflicts and limits. Covers F10.

## M9 — UI polish, testing and deployment

Dependencies: chosen release scope complete; list incomplete extensions explicitly.

Tasks: keyboard/transcript/accessibility work, readable multilingual layout, API/browser regression tests, latency/cost measurements, fixture/live distinction, setup and demo rehearsal, retention/access checks and deployment target validation. Choose public-access controls and authorize publication before deploying.

Acceptance: release's applicable F01–F12 pass with test commands/results and manual evidence in `PROGRESS.md`; clean checkout setup works; demo runs without concealed fixture substitution; hosted worker/storage lifecycle matches the architecture or a revised decision. Deployment can remain explicitly unperformed when not authorized.

## Delivery discipline

Keep the fixture path operational at every milestone. Reduce UI decoration, example breadth and lesson length before weakening cancellation, validation or timing. Do not add WebSockets, a distributed queue, OCR or an expression evaluator to compensate for unmeasured issues. A failed provider spike should revise the decision and milestone evidence, not produce a false completion claim.
