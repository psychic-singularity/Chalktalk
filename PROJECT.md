# ChalkTalk AI — product specification

Current M5 update (2026-11-30): push-to-talk can interrupt generation, synthesis, speech and drawing; the registered applied prefix/heard text is reconciled before a focused doubt, and Resume lesson creates a new turn against the preserved original scene. Controlled TCP/rapid-interruption tests pass. This supersedes the M4-only commitment boundary below; live quality and refresh recovery remain unverified/unimplemented. See [sessions](docs/sessions.md) and the authoritative PROGRESS handoff.

Current M4 update (2026-11-30): drawings now follow actual audio time at aligned spoken cues, with progressive strokes and deterministic seeking within the current segment. The circle demonstration at `/sync-demo` offers configured live speech and a separately labeled keyless silent timing fixture. Core mocked-clock and twenty-event Chromium dispatch gates pass; live spoken-phrase accuracy remains unverified. Whole steps still commit after playback ends; partial-prefix reconciliation remains M5. This supersedes the older M3 synchronization boundary below. See [synchronization](docs/synchronization.md) and the current PROGRESS handoff.

Updated: 2026-11-30. Positioning supplied for the **Scaler × Wispr Flow Build for Bharat hackathon, Inclusive Education theme**. M0/M1/layout/semantic readiness, M2 text teaching, M3 speech input and timestamped TTS/sequential playback are implemented to their scoped boundaries. Mocked/fixture/browser evidence is separate from pending live teaching/voice quality acceptance. M4 previews draw at aligned phrases; whole steps commit after narration ends. Partial-prefix reconciliation remains M5.

Current runtime selection and verification scope are documented in the authoritative handoff in [PROGRESS.md](PROGRESS.md): a fresh local read selects `google/gemma-4-31b-it` without `:free`; current live compatibility is unverified. Code/example defaults remain Nemotron/Fireworks. Historical Nemotron evidence must not be attributed to Gemma, and M2 narration correctness remains open.

## Product and learner

ChalkTalk is a voice-first, multilingual, adaptive AI teacher for Indian students who are more comfortable learning in their native language while studying English-medium academic resources. It reduces linguistic and conceptual barriers through spoken explanations, synchronized whiteboard diagrams, contextual interruptions and misconception-aware teaching.

The initial language modes remain **Hindi, Hinglish and English**. Explain concepts naturally in Hindi/Hinglish while retaining examination-relevant English academic terms in narration, captions and board labels. Broader Indian-language coverage is a later validation task, not a shipped claim. Language preference, accent or English fluency must never be treated as evidence of conceptual weakness.

## Primary experience

1. Start a temporary session; choose language, captions and explanation pace.
2. Ask a spoken question, with editable transcription and text input as a fallback.
3. Hear the first short teaching segment and watch validated drawings appear against actual audio time. Generate following segments incrementally, with at most a small ready lead.
4. Interrupt or record a contextual doubt. Stop speech/pending drawings immediately and preserve applied objects. Reconcile the applied prefix before generating a replacement turn.
5. Refer naturally to the board: “Explain the left node”, “Highlight the second equation”, or “Remove the right subtree”. Resolve stable IDs from semantic labels/roles, geometry, order and relationships; clarify ambiguity before a destructive action.
6. Answer a brief concept check or explain reasoning. The tutor updates session-local evidence of understanding, weak concepts and suspected misconceptions, then adjusts the next segment.
7. Upload an English-medium lecture PDF and request a bilingual explanation with document/page citations.
8. When no secret keys are configured, choose a **clearly labeled demonstration mode** with predefined examples/audio and scripted teaching branches. Never imply prerecorded/demo output was generated or transcribed live.

## Scope and priorities

| Boundary                          | Required outcome                                                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Completed baseline                | M0/M1: custom SVG, validated commands, stable object IDs, KaTeX, restricted plotting, layout/groups/connectors, snapshots and provider-free playground                    |
| Semantic readiness (delivered)    | Optional validated semantic label/role/relationships and backward-compatible serialization                                                                                |
| M2 text slice (fixture verified)  | Incremental bilingual text sessions, bounded references and scripted student evidence; OpenRouter first-segment live smoke verified; broader quality pending              |
| Core teaching gate, M2–M5         | Incremental bilingual teaching, captions/pace/preferences, semantic references, adaptive evidence/misconception tracking, spoken input/output and turn-safe interruptions |
| Hackathon MVP completion, M6 + M9 | Session-local lecture grounding plus reliable demo/live modes, accessibility, integration verification and authorized deployment/handoff                                  |
| Optional/deferred M7              | Deterministic interactive simulation only after core teaching is reliable                                                                                                 |
| Deferred M8                       | Student input/advanced drawing assessment; not a release dependency                                                                                                       |

Adaptive learning is **core**, not a stretch goal. Session-scoped memory is sufficient: do not add Qdrant, authentication, persistent user databases, long-term learner profiles, distributed queues or complex infrastructure to the MVP. Preserve the chosen frontend/backend/provider stack; Qdrant is deferred rather than replaced by another database. PyMuPDF remains the planned PDF parser.

Hands-free always-listening barge-in, broad handwriting recognition, scanned-PDF OCR, arbitrary generated simulations, collaboration and general graph layout remain deferred. Push-to-talk/button interruption is the initial interaction assumption.

## Functional requirements and evidence

| ID                               | Requirement / acceptance evidence                                                                                                                                                                                                                                                        |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F01 Voice entry                  | Bounded recording → Sarvam transcription → editable question. Permission denial, silence and format failures have text recovery.                                                                                                                                                         |
| F02 Incremental teaching         | OpenRouter/optional Gemini/fixture planner emits short validated narration/drawing segments. First segment is usable while subsequent segments are pending; no detailed full-lesson instruction batch is awaited upfront.                                                                |
| F03 Synchronization              | ElevenLabs alignment resolves drawing anchors; the active audio media clock drives dispatch. Foreground fixture test: at least 20 events within 150 ms of scheduled media time; review semantic timing separately.                                                                       |
| F04 Semantic board               | Relevant teaching objects have stable IDs, labels and roles, with optional directed relationships. Identity survives moves, updates, doubts and serialization. Rendering remains deterministic and code-free.                                                                            |
| F05 Interruption safety          | Stop local audio/events promptly (target 150 ms), commit only applied operations, invalidate pending work using turn ID plus epoch, and reject late responses. Completed objects survive.                                                                                                |
| F06 Diagram references           | Demonstrate the left-node, second-equation and right-subtree requests. Resolve known IDs; explain/clarify ambiguous references. Validate a bounded target set before erase; do not infer a subtree from mere visual proximity.                                                           |
| F07 Bilingual scaffolding        | Curated Hindi/Hinglish explanations retain English academic terminology needed for examinations. Review comprehension, pronunciation, captions and terminology; English fallback remains available.                                                                                      |
| F08 Lecture grounding            | Upload text PDFs, extract page-aware chunks into session memory, retrieve only requested documents, and cite valid pages. Include a Hindi/Hinglish query against an English source. Unsupported scans/encryption fail clearly.                                                           |
| F09 Optional simulations         | Registered deterministic calculations and bounded controls, after the core is reliable. No generated executable code.                                                                                                                                                                    |
| F10 Deferred student assessment  | Preserve the future boundary; no general drawing/handwriting assessment is required for the hackathon MVP.                                                                                                                                                                               |
| F11 Resilience and demonstration | Recover from provider, buffering and expiry failures. Keyless demonstration is explicit, includes scripted adaptive behavior and known audio/drawing timing, and makes no live-generation claim.                                                                                         |
| F12 Handoff                      | A fresh developer can install/run/test from docs, distinguish implemented vs planned features, and run demonstration mode without secrets once its milestones are delivered.                                                                                                             |
| F13 Adaptive learning — core     | Track demonstrated understanding, weak concepts and suspected misconceptions within the session, linked to student-message/check evidence. A misconception triggers a targeted explanation/check; later evidence can revise or dismiss it. Do not infer mastery from tutor output alone. |
| F14 Accessibility                | Visible captions/transcript, keyboard controls, adjustable pace and language preferences. Natural voice commands cover pause/resume, pace/language changes and diagram references, subject to transcription/reference validation.                                                        |

## Current capabilities versus future behavior

M3 TTS now supplies ElevenLabs MP3 audio with separate original/normalized character alignments and sequential browser controls. M4 previews draw progressively at aligned phrases; whole teaching steps commit after narration ends via existing delivery. Server-only voice/model/language settings, bounded optional in-memory caching and text recovery are documented in [voice output](docs/voice-output.md). Mocked/silent-audio browser evidence does not establish live multilingual pronunciation quality.

The user-requested M3 speech-input subset captures bounded push-to-talk audio, transcribes through backend Sarvam and offers an editable transcript before teaching submission. Text fallback remains available. Mocked/synthetic-browser evidence is separate from pending physical microphone/live recognition acceptance. See [voice input](docs/voice-input.md). Tutor speech and sequential playback are implemented separately as described above; M4 synchronization has mocked/silent-browser evidence; live spoken-phrase accuracy remains unverified.

The board supplies geometry/order, groups/containment/connectors, labels/roles and validated relationships. M2.1 adds bounded text references/subtree enumeration, progressive lesson metadata/cues, incremental fixture/OpenRouter teaching (optional explicit Gemini), a disclosed rubric and provisional model estimates linked to delivered checks and student quotes. Arbitrary natural-language resolution, general learner assessment and live interruption remain unimplemented. A live OpenRouter first-segment smoke is verified; broad multilingual lesson behavior remains unverified.

Legacy fixtures/snapshots may lack semantic metadata and remain valid. M2 validates annotations on created teaching objects; do not invent meaning for legacy shapes. Equation kind provides an explicit ordinal fallback; missing node semantics clarify. The development playground remains local; the classroom uses server sessions.

## Constraints and targets

- Existing stack and working components remain intact: Next.js/TypeScript/Tailwind/Zustand, FastAPI/Python/Pydantic, SVG/KaTeX, Zod, Gemini, Sarvam and ElevenLabs. D25 records the subsequent user-authorized teaching switch to OpenRouter Nemotron 3.5 Lightning; the other providers remain unchanged.
- REST and polling first, one long-running API process for the controlled demo. Streaming/WebSockets require measured necessity.
- Proposed speech segments: 1–3 sentences, usually 4–12 seconds, hard limit 20 seconds; at most eight segments/120 seconds per turn. A brief outline is permitted, not full upfront detailed teaching.
- Provisional first-playable-segment target remains 8 seconds after accepted text input, excluding STT. Measure latency/cost rather than promise unverified performance.
- Captions follow delivered narration. Pace changes must preserve audio-time authority; proposed playback-rate controls are validated in M3/M4.
- All learning, conversation, board and PDF context is session-scoped and expires. Process restart may lose it. No persistent student profile is implied.
- No secrets in browser code or logs; uploaded data/provider output is untrusted. PDF/LLM text never becomes executable code or markup.
- Existing layout limits, command validation, idempotence, tombstones, source attribution and deterministic calculations remain in force.

## Assumptions and unresolved choices

The target browser remains desktop Chromium for initial evidence. Model/voice access, pronunciation/normalization/alignment quality, pace settings, multilingual PDF query expansion, hosting and spending cap need verification. M2 text/session/reference/learner contracts are executable with fixture evidence; richer audio and assessment contracts remain design targets.

The supplied hackathon positioning is product context, not a claim that submission rules were independently verified. Use PROJECT for scope, ARCHITECTURE for contracts, ROADMAP for sequence, PROGRESS for evidence and DECISIONS for rationale.
