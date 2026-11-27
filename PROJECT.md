# ChalkTalk AI — product specification

Updated: 2026-11-28. Status: M0 initialization and M1 local whiteboard engine are implemented; AI teaching, voice and contextual session behavior remain planned.

## Purpose and experience

ChalkTalk AI mimics a human teacher: it listens to a student's question, speaks an explanation, and progressively constructs a whiteboard containing diagrams, equations, graphs, and illustrations. Students can stop the explanation, ask a contextual doubt, and continue learning from the objects already on the board.

The core asset is a versioned teaching protocol containing narration and structured board operations. Speech alignment becomes a media timeline; a deterministic renderer applies operations at actual playback timestamps. The LLM proposes content, not executable rendering code.

Primary journey:

1. Open a session and choose English, Hindi, or Hinglish.
2. Press Record, ask a question, stop, and review/edit the transcription. Text entry remains available.
3. Request an explanation. The first short segment becomes playable while later segments are prepared.
4. Press Play. Hear narration and see incremental board objects and transcript highlighting.
5. Press Interrupt or start recording a doubt. Speech and pending drawings stop immediately; completed objects remain. After state reconciliation, ask about the current board.
6. The tutor answers in context and explicitly updates, highlights, or extends existing objects using their IDs. The interrupted explanation is not automatically resumed.
7. Optionally attach a lecture PDF, ask a document-grounded question, and inspect page citations.
8. Explore an allowlisted simulation or draw an answer and request feedback.

## Scope and priority

All requested capabilities remain on the roadmap. Deliver them in reliable increments rather than claiming the entire platform at the first demo.

| Delivery boundary         | Required behavior                                                                                                                                                                                                 |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core hackathon MVP, M0–M5 | Custom SVG board, validated Gemini lessons, Sarvam voice input, ElevenLabs aligned narration, English/Hindi/Hinglish, incremental short segments, synchronization, interruption, conversation and board awareness |
| Extended demo, M6         | Text-based lecture PDF ingestion and session-scoped Qdrant retrieval with page citations                                                                                                                          |
| Extended demo, M7         | One deterministic interactive simulation; extensible allowlist                                                                                                                                                    |
| Extended demo, M8         | Student pen/eraser interaction, persisted stroke IDs, contextual feedback; narrow interpretation scope                                                                                                            |
| Release gate, M9          | Integrated tests, accessibility, setup/demo documentation, measured performance, authorized deployment                                                                                                            |

M6–M8 are product requirements, not deleted scope. If the hackathon ends after M5, report the delivered core and incomplete extensions explicitly. Realtime hands-free barge-in, arbitrary simulations, general handwriting recognition, accounts, collaboration, durable cross-device history, OCR, and production-scale infrastructure are deferred unless separately requested.

## Functional requirements

| ID                  | Requirement and acceptance evidence                                                                                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F01 Voice input     | Record a bounded utterance, transcribe through Sarvam, edit it, and submit. Denied permissions, silence, and unsupported formats offer text recovery.                                                                                |
| F02 Teaching        | Gemini produces schema-valid short narration segments with meaningful board operations. Invalid output never reaches playback.                                                                                                       |
| F03 Synchronization | ElevenLabs alignment resolves speech anchors. Over 20 fixture events in a foreground tab, drawing dispatch differs from its scheduled audio time by at most 150 ms. Review semantic alignment separately on live lessons.            |
| F04 Board           | Render text, shapes, arrows, equations, sampled graphs, and composed illustrations. Objects have stable IDs; updates preserve identity; existing objects survive a contextual doubt.                                                 |
| F05 Interrupt       | Interrupt stops local speech and event dispatch within a target 150 ms of the UI action; no later stale segment/event mutates the board. Applied operations survive, with server reconciliation verified by race tests.              |
| F06 Context         | The next doubt receives bounded conversation history and the reconciled board snapshot. A demonstrated answer correctly refers to and updates an existing object.                                                                    |
| F07 Languages       | Three curated questions each in English, Hindi, and Hinglish complete capture-to-explanation with reviewed pronunciation, readable text, and meaningful timing. Hinglish is a product language mode, not an assumed provider locale. |
| F08 PDFs            | Upload an allowed text PDF, index it, and answer with document/page citations scoped to the session. An unsupported scanned PDF yields a clear limitation; an unrelated document cannot leak into retrieval.                         |
| F09 Simulations     | A registered simulation exposes bounded controls and changes visual state through deterministic calculations. No generated code is evaluated.                                                                                        |
| F10 Student work    | Student strokes/erasures retain IDs and attribution. Feedback uses the selected work and current lesson context; unsupported interpretation is stated rather than guessed.                                                           |
| F11 Resilience      | Fixture mode, loading, retries, audio failure, buffering, expiration, and provider failures are visible and recoverable. Pausing does not advance drawings.                                                                          |
| F12 Handoff         | A new developer can install, run, test, and demonstrate the implemented milestone using repository docs and safe environment examples.                                                                                               |

## Technical and quality constraints

- Required stack is recorded in `AGENTS.md` and `ARCHITECTURE.md`. The M0 frontend/backend scaffold is verified; no provider account or live teaching integration is verified yet.
- REST first; one long-running FastAPI worker for the MVP. No distributed job queue or application database initially. Qdrant is introduced at M6 for retrieval, not conversation storage.
- Single active browser writer per session. Refresh can recover a retained session; process restart may lose sessions. Persistent IDs mean stable within session lifetime, not promised durable storage.
- Proposed segment size: 1–3 sentences, usually 4–12 seconds of speech, up to 20 seconds hard limit. Provisional first-playable-segment target: 8 seconds after accepted text submission, excluding STT; measure P50/P95 before committing a guarantee.
- Maximum eight segments per turn and 120 seconds total audio. Favor one visual idea per segment; split/replan overlong speech rather than truncate spoken audio.
- Never expose provider credentials to the browser. Treat questions, PDFs, transcripts, and model output as untrusted data.
- Provide transcript, keyboard controls, visible recording state, and explicit playback gestures. Use readable Devanagari/Latin fonts and a responsive SVG viewport.
- Educational content and pronunciation require review; schema correctness is not pedagogical correctness.

## Assumptions and open questions

Assume a controlled hackathon audience, a desktop Chromium demo browser, push-to-talk interruptions, and local development initially. These are proposals. Provider model/voice choices, embedding model, deployment host, available budget, multilingual alignment quality, and student-work interpretation are unresolved. M0 tooling versions and runnable local commands are recorded in `README.md` and lockfiles.

The authoritative technical contracts are in `ARCHITECTURE.md`; work sequencing is in `ROADMAP.md`; actual status and next task are in `PROGRESS.md`; tradeoffs are in `DECISIONS.md`.
