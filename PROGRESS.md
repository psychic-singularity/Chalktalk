# Current project progress

Last updated: 2026-11-30.

## Lesson responsiveness handoff — 2026-11-30 (authoritative)

The user requested end-to-end generation/playback optimization after M4. This section supersedes the next-task/status wording of older handoffs below. Existing uncommitted M4 work was preserved. No dependency, model, credential, paid-service, streaming, WebSocket, deployment or M5 prefix-reconciliation changes were made.

### Delivered behavior and measured cause

The baseline gated next LLM generation on whole-step delivery, then started next TTS only after current playback. Question submission awaited a separate canonical-session GET; delivery awaited a separate turn GET; polling continued at 500 ms during generation status. The existing 1–3-sentence/600-code-point segment contract was retained and its one-advance/short-speech guidance strengthened.

New lessons speak automatically once the first validated segment is ready (checkbox opt-out and browser-blocked Resume recovery retained). Actual playing requests one next plan. The browser synthesizes that plan during current playback, holds at most current plus one future item, and never plays future speech/drawings before current acknowledgement. A future error does not stop useful current speech. Poll only real preparation at 150 ms. Bundle mutations remove the sequential canonical GETs.

Preparation uses an explicit private prospective scene/catalog with conditional prerequisites. Canonical messages, learner evidence, introduced coverage, board, revisions and bindings remain delivered-only. Ready successor playback checks the expected canonical starting snapshot. Cancellation aborts requests, drops queued TTS, and explicitly cancels owned server preparation; an accepted synchronous provider thread retains its resource slot until it exits. Late responses and stale bundle replay cannot replace newer sessions. Stopped missing continuations can resume explicitly, including cancellation during acknowledgement. Full applied-prefix reconciliation remains M5.

Numeric telemetry is bounded to 256 memory-only samples per session, with P50/P95 and error/cancel outcomes visible in the playback timing panel. Instrumented boundaries: STT upload→validated transcript, actual LLM/repair/validation, complete validated generation, TTS request→validated speech, Ask→first actual playing, ended→next playing, and media-clock drawing dispatch. STT/TTS responses also expose Server-Timing. No transcripts, lesson text, audio or credentials enter metrics. Fixture LLM duration is null rather than invented. New contracts/fixtures are documented in D37 and [pipeline performance](docs/pipeline-performance.md).

### Actual controlled before/after benchmark

Baseline captured **before editing behavior**; final optimized rerun used the same three authored lessons (binary tree, stepwise Pythagoras, Hinglish binary search), each repeated three times. Production API/coordinator/TTS validation and Chromium silent MPEG playback were used with controlled generation 250 ms, TTS 400 ms and API delay 30 ms. Reported values are elapsed observations, not arithmetic estimates. Full runs and stage observations: [benchmark results](docs/pipeline-benchmark-results.json).

| Metric                                        | Before             | Final optimized        |
| --------------------------------------------- | ------------------ | ---------------------- |
| Time to first audio, median / P95 (9 samples) | 1261.5 / 1672.7 ms | **1150.5 / 1393.6 ms** |
| Between-step silence, median / P95 (15 gaps)  | 1151.4 / 1516.1 ms | **220.5 / 569.0 ms**   |
| API requests including setup/health           | 200                | **146**                |
| Generation calls / TTS calls / played clips   | 24 / 24 / 24       | **24 / 24 / 24**       |
| Mock TTS transport median                     | 406.896 ms         | 404.017 ms             |
| Concurrent TTS request maximum                | 1                  | 1                      |

Median first audio improved 8.8%, median silence 80.8%, and request count 27.0%. Nearly unchanged mock TTS transport demonstrates overlap/overhead improvement rather than a faster provider or extra speculation. Earlier optimized trial recorded 1069.8 ms first audio /224.2 ms gap medians; the table deliberately uses the final-code rerun, including its 569 ms worst gap. Small local samples reflect scheduling/compilation variation. No live provider, physical audio, speech accuracy or live STT-latency claim follows. Text-input samples do not benchmark STT, whose instrumentation has mocked regression proof.

### Verification

- API `.venv/Scripts/python.exe -m pytest -q` from `apps/api`: **315 passed, 3 skipped**. Includes one-ahead dedup/canonical isolation, actual OpenRouter compiler with mocked provider and stable uncommitted bindings, deferred failure before/after acknowledgement, cancellation before thread start, retained busy-thread slots, restart after ack, stale replay bundles and shared contract fixtures. Optional live checks remain skipped.
- `npm run test`: **159 passed, 1 skipped**. Includes queued TTS before ended with acknowledgement gate, future TTS failure isolation, abort/late result discard, actual-playing generation trigger, session replacement, scoped numeric metrics, atomic bundled network updates, schema parity and stale failed-turn reconciliation.
- `npm run typecheck`, `npm run lint`, API Ruff and `-m app.export_contracts --check`: passed. Updated `turn.v1`, added `prefetch.v1` and `lesson-update.v1`; no lockfile changes.
- `npx playwright test tests/e2e/pipeline-benchmark.spec.ts` with isolated API8013/Next3013, `PIPELINE_BENCHMARK=before` then final `after`, repository Playwright cache: **9 runs passed in each condition**. Labels select artifact names, not runtime modes; before was captured on original M4 source. Current source only reproduces optimized behavior. Summarizer `tools/summarize_pipeline_benchmark.py` retains safe numeric authored results; raw runs remain ignored.

- Full Chromium regression `npx playwright test --workers=2` with isolated controlled fixture API8013/Next3013 and repository browser cache: **25 passed, 1 skipped** (the benchmark is explicitly opt-in). Includes Ask-only automatic actual playback and successor synthesis before the first ended event, manual/autoplay-blocked recovery, text fallback, synthetic STT, M4 seek/pause/cancel/replay, semantic teaching and all whiteboard tests. Twenty circle events measured P95 **8.976 ms**, maximum **10.175 ms**, below 150 ms. All owned servers were stopped before the build. No live speech/recognition quality claim.

- `npm run build`: **passed** after stopping the isolated servers; existing routes and `/sync-demo` compile and prerender. Targeted Prettier, Ruff, schema drift and documentation link checks pass. No dependency/lockfile or user `.env` changes.

### Limits and exact next task

REST/polling remains sufficient for the measured improvement; no evidence presently justifies streaming infrastructure. Live provider eligibility, M2 narration correctness, M3 STT/TTS/physical-device quality and live latency remain unverified. MP3 decoding occurs at transition after prefetched validated bytes arrive; acknowledgement and media startup leave a measurable gap. Background throttling/hardware latency and arbitrary multilingual normalization remain the prior M4 limits.

**Exact next task:** when live provider access is eligible and authorized, run the same authored lessons with English/Hindi/Hinglish speech and record real STT/LLM/TTS/first-audio/gap distributions plus human phrase alignment/pronunciation review. Do not infer live performance from controlled fixture results or start M5/deployment automatically.

## M4 synchronization handoff — 2026-11-30 (authoritative)

This is the current implementation/evidence record and supersedes the historical M3 continuation handoff below. The user explicitly requested M4. No model, credential, billing, dependency or deployment settings were changed; no live provider request was made. Current local configuration provenance remains the previous handoff, not a newly verified running-server configuration.

### Delivered scope and completion boundary

**Requested M4 engine implemented; core synchronization tests and foreground synthetic timing gate pass.** Backend Unicode phrase/occurrence/start-or-end resolution uses validated original TTS character alignment. It supports punctuation, case folding, canonical composition, Devanagari combining marks, mixed scripts, grouped character entries and repeated phrases. Full command replay/identity checks occur before synthesis. Ordered events preserve action IDs, object IDs, operation indices, actual aligned seconds and bounded/clamped create durations. Missing/mismatched alignment or unresolved/backwards anchors reject explicitly; no estimated timing or automatic paid retry.

The classroom uses independent timeline validation, media-clock scheduling, snapshot/reducer execution and SVG animation rendering modules. One frame loop samples actual currentTime; pause/waiting freeze progress and duplicate playing events cannot duplicate loops. Network stalled alone does not freeze buffered playback. Each command runs once per traversal; seeking restores the current segment snapshot and deterministically rebuilds commands and partial strokes. Completion checks the final audio time before existing whole-step delivery. Stop/error/unmount/pagehide/expiry cancel pending requests, frames, listeners, URLs and stale audio callbacks. Applied classroom preview freezes on stop; server state still commits whole steps after ended. Captions expose the current segment narration when enabled, and current-segment seeking is available in classroom controls.

`/sync-demo` demonstrates circumference, center and radius with an authored live explanation through the production path. Its separate, clearly labeled keyless silent fixture uses authored MPEG frames and prescribed alignment, twenty drawing events (including seventeen simultaneous highlights), the same production scheduler/executor/renderer, seek controls and displayed dispatch metrics. No generated speech or student recordings were saved. The homepage links the demo.

### Contracts and decisions

New `timeline.v1` schema and shared circle/Unicode valid/invalid fixtures; additive paired `segment`/`board` synthesis request fields and optional response `timeline`. Narration-only synthesis remains compatible. The body limit is now 1,200,000 bytes for bounded snapshots. Teaching protocol remains 1.0 and existing cue/command fields remain unchanged; cue matching now accepts documented Unicode/punctuation equivalence in Python and TypeScript. The browser checks command equivalence, entire reducer replay and decoded media bounds before dispatch. Cache entries retain base speech, with timelines recompiled per request. See D36 and [synchronization](docs/synchronization.md) for exact rules and source references.

### Checks and measured evidence

| Command / environment                                                                                                                                         | Result and evidence boundary                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API `.venv/Scripts/python.exe -m pytest -q` from `apps/api`                                                                                                   | **303 passed, 3 skipped.** Full offline API suite, including alignment, Unicode/repeated cues, timeline bounds/order, invalid references/IDs, cache isolation and legacy synthesis. Optional live gates remain skipped.                                                                                                                            |
| `npm run test`                                                                                                                                                | **150 passed, 1 skipped.** Full frontend suite; mocked-clock tests cover playback, pause/resume, buffering, simultaneous events, missing timeline, deterministic forward/back seeking, cancellation, repeat traversal and stale callback/frame cleanup.                                                                                            |
| `npm run typecheck`; `npm run lint`                                                                                                                           | **Passed.** A prior typecheck raced an isolated dev-server restart and saw missing generated `.next/dev/types` files; standalone verification after teardown passes.                                                                                                                                                                               |
| `npm run build`                                                                                                                                               | **Passed.** Production build includes `/sync-demo` and the existing routes.                                                                                                                                                                                                                                                                        |
| `PLAYWRIGHT_BROWSERS_PATH=<repo>/.cache/playwright`, `E2E_BASE_URL=http://127.0.0.1:3012`, `npx playwright test tests/e2e/sync.spec.ts tests/e2e/tts.spec.ts` | **4 passed.** Isolated fixture API 8012 and frontend 3012. Real Chromium silent MP3 decode/media clock, SVG pause freeze, forward/back seeking, cancel/replay/navigation teardown, classroom autoplay recovery, sequential canonical delivery and provider-failure text fallback. Both owned servers stopped.                                      |
| Timing test rerun `npx playwright test tests/e2e/sync.spec.ts -g "twenty foreground"` under the same isolated environment                                     | **1 passed. Twenty dispatches; absolute P95 12.044 ms, maximum 19.383 ms**, against the 150 ms target. Combined gate earlier measured P95 9.146 ms / maximum 23.268 ms. Finite-value assertions prevent NaN from passing. These measure media-clock dispatch lateness, not hardware audio latency, visible paint time or spoken semantic accuracy. |
| API `-m app.export_contracts --check`, Ruff checks/format; targeted Prettier and `git diff --check`                                                           | **Passed.** No package/lockfile change.                                                                                                                                                                                                                                                                                                            |

### Limits and exact next task

M2 narration truth and M3 live voice/account/recognition/pronunciation acceptance remain open. Earlier safe live TTS probes failed for payment/access and voice lookup; M4 does not establish those prerequisites are fixed. Original alignment whose text changes (including `12` to `twelve`) fails without an explicit span map; normalized alignment is not a timing substitute. Timeline extent is last aligned character end; browser decoding independently verifies actual audio duration. Background frame throttling, hardware/output delay and human perceived synchronization are not guaranteed by the foreground fixture measurement. First-playable-segment latency P50/P95 remains unmeasured.

Seeking covers the active uncommitted segment, not replaying committed lesson history. Stop preserves the applied preview but does not reconcile it to the server; restarting reconstructs the canonical segment, and text delivery replaces the preview with the complete canonical step. Delivery already submitted cannot be undone. Partial-prefix board/history/visual-binding reconciliation remains **M5**, and has not been implemented or accepted. No PDF, simulation, persistent storage or deployment work was started.

**Exact next task:** once the intended ElevenLabs voice/account is eligible and live requests are authorized, review the authored circle explanation plus Hindi/Hinglish segments for actual returned character fidelity and perceived phrase-to-drawing timing, and measure first-playable latency P50/P95. Record sanitized device/browser/model/voice conclusions without saving speech or credentials. This is a remaining live acceptance gate, not authorization to provision providers or begin M5 automatically.

## Historical M3 independent-session handoff - 2026-11-30

This section is the current continuation record. Every checkpoint below is historical, including headings that previously said “current” and their next-task/test-count statements. Preserve existing uncommitted work. This handoff task changes documentation only; it does not authorize new features, provider/model changes, billing changes, publication or M4.

### Current milestone and completion boundary

- **Current scope: M3 voice input and timestamped TTS/playback, plus focused M2 teaching stabilization exposed during M3 testing.** The user reports M3.1 speech input completed. Repository evidence establishes mocked/synthetic-device capture/transcription and playback, not independently verified live Sarvam recognition quality.
- **Implemented:** MediaRecorder push-to-talk, editable transcripts/text fallback, backend Sarvam STT; ElevenLabs timestamped single-segment synthesis, sequential play/pause/resume/stop, cancellation and optional bounded memory cache; generic array planning examples, no-op/placement repair guidance, field-specific learner-evidence repair, and sanitized TTS payment/configuration errors.
- **Partial:** M2 generated lesson/narration quality and live recovery after the latest fixes; M3 live account/voice access, pronunciation/normalization/alignment accuracy, real-device permissions/autoplay, captions/pace behavior and natural voice-command execution. A safe live TTS request has not produced audio. M3 as a whole is not accepted complete.
- **Not implemented:** precise whiteboard synchronization, audio-prefix reconciliation, PDF retrieval and later roadmap work. No M4–M9 work is authorized by this handoff.

### Actual local settings and provenance

A fresh `Settings()` read during this handoff returned the following non-secret fields (not necessarily the settings loaded by an already running server):

```dotenv
APP_MODE=live
TEACHING_PROVIDER=openrouter
OPENROUTER_MODEL=google/gemma-4-31b-it
OPENROUTER_UPSTREAM=auto
OPENROUTER_REASONING=disabled
TEACHING_DIAGNOSTICS=true
SARVAM_MODEL=saaras:v4
ELEVENLABS_MODEL=eleven_flash_v2_5
ELEVENLABS_LANGUAGE_CODE=auto
TTS_CACHE_ENTRIES=0
TTS_CACHE_TTL_SECONDS=300
```

Sarvam/ElevenLabs keys and an ElevenLabs voice ID are present; presence proves neither validity nor entitlement. Values were not printed or edited. Current Gemma ID has **no `:free` suffix**; do not restore an older override, switch endpoints/models or infer account billing without authorization. Code/example teaching defaults remain Nemotron 3.5 Lightning/Fireworks. The user reported testing Nemotron 3.5 Super VL through OpenRouter; earlier full visual-traversal success belongs to Nemotron/Fireworks. Local rejected-plan diagnostics identify the provider, not an independently proven model/configuration. Do not attribute every captured failure or successful graph run to the latest `.env` model. D32 is historical; D35 and this snapshot supersede its current-selection wording.

No live inference or provider calls were made in this documentation task. Earlier live TTS probes with only authored “Hello.” returned **402/payment_required**, then **404/voice_not_found** on a later attempt. No audio/alignment was returned. Account/voice GET probes returned 401, so credits versus paid-only access could not be established; a valid voice may still encounter the earlier payment restriction. Latest field presence does not establish that those restrictions are fixed. A tool-side local health probe was unavailable, so server PID/settings/reload state are unverified. Task-owned fixture servers on 8011/3011 were stopped after testing; never reuse historical PIDs. Root `.env` changes require backend restart; rewrite destination changes require frontend restart.

### Implemented behavior and important files

| Area                 | Files and behavior                                                                                                                                                                                                                                                                                                                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Voice API/settings   | `apps/api/app/api/voice.py`, `config.py`, `main.py`, `.env.example`, `apps/web/next.config.ts`: same-origin `/api/voice/transcribe` and `/api/voice/synthesize`, explicit Origin checks/no-store, backend-only secrets and provider lifecycle                                                                                                                                    |
| STT                  | `apps/api/app/providers/sarvam.py`, `schemas/voice.py`; frontend `apps/web/src/features/voice/{recorder.ts,voice-input.tsx}`: 25-second capture, 2 MiB raw audio, container/MIME checks, bounded Sarvam REST transport, English/Hindi/Hinglish modes, permission/error/cancel states; transcript review before existing Ask                                                      |
| TTS                  | `apps/api/app/services/tts.py`, `schemas/speech.py`; frontend `features/voice/{speech.ts,lesson-audio.ts,teaching-audio.tsx}`: narration ≤600 characters, MP3 and separate original/normalized alignment, finite monotonic arrays, ≤60-second bounds, two upstream calls/process, deadlines, URL cleanup and stale-result guards                                                 |
| TTS cache/errors     | Memory-only opt-in LRU/TTL cache, disabled by default; classroom never opts in. `tts_payment_required` preserves upstream 402; upstream 404 becomes application 502/`tts_configuration_not_found`; other failures stay sanitized. Valid configuration/credit access must be resolved separately.                                                                                 |
| Teaching integration | `apps/web/src/features/session/classroom.tsx` wires speech controls to the existing `store.ts`; only the canonical next segment is synthesized. **Whole step delivery occurs after media `ended`**, using existing `/text-delivery`; next work is prepared incrementally. No character-to-drawing scheduling or independent drawing timers.                                      |
| Planner/repair       | `apps/api/app/providers/{openrouter.py,teaching.py}`: reusable cell/pointer/range/highlight example, graph-specific wording, no-progress repair keyed to committed catalog/board/concepts, and exact `learnerUpdate.description` repair. The description requirement is prompt guidance plus existing runtime validation, **not** a new conditional provider-schema enforcement. |
| Layout               | `apps/api/app/services/visual_compiler.py`: explicit blocked placements still reject. Error reports requested slot, 180×96 node dimensions and up to six free logical slots from the private candidate scene. Columns 0–4; row wrapping is required for more than five cells. No existing geometry/collision rules changed.                                                      |
| Contracts/tests      | `contracts/{voice,synthesis-request,synthesis}.v1.schema.json`, `fixtures/{voice,synthesis}.json`, `app/export_contracts.py`, `tests/{test_voice,test_tts,test_openrouter,test_visual_compiler,test_teaching_progression}.py`; frontend `features/voice/{recorder,speech}.test.ts`; browser `tests/e2e/{voice,tts}.spec.ts` and scoped `classroom.spec.ts` selectors             |
| Documentation        | `docs/voice-input.md`, `docs/voice-output.md`, `docs/teaching-actions.md`; root README/PROJECT/ARCHITECTURE/ROADMAP/DECISIONS/AGENTS reflect executable versus proposed behavior.                                                                                                                                                                                                |

No Sarvam/ElevenLabs SDK was installed. Existing `httpx2==2.16.2` was promoted from development-only to runtime dependencies for REST; all resolved versions were retained. New fixtures contain authored text/mock MP3 headers, and browser tests construct silent MPEG frames in memory. They are not generated speech or student recordings. Session history/board remain server-authoritative, in-memory and delivery-owned.

### Checks actually executed and their scope

API commands run from `apps/api` using `.venv/Scripts/python.exe`; frontend commands run from root. Results marked historical were executed earlier in this conversation, not repeated in this documentation task.

| Command                                                                                                                                                                                                                                                                                                                                  | Result / evidence boundary                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `-m pytest -q tests/test_tts.py tests/test_voice.py tests/test_health.py tests/test_openrouter.py::test_array_noop_repair_uses_committed_scene_and_preserves_state tests/test_visual_compiler.py::test_repeated_explicit_slot_reports_free_space_without_moving_objects tests/test_teaching_progression.py -k 'not optional' --tb=short` | **Fresh: 68 passed, 1 deselected.** Current focused voice/config/error, array/layout and answer-repair gate. Optional live test explicitly excluded.                                                                                                                                                               |
| `-m app.export_contracts --check`                                                                                                                                                                                                                                                                                                        | **Fresh: all eleven schemas match.** Existing canonical teaching/board schemas unchanged; three additive voice schemas.                                                                                                                                                                                            |
| `uv --cache-dir .cache/uv lock --check --offline`                                                                                                                                                                                                                                                                                        | **Fresh: passed, 28 packages resolved.** No network/package version update.                                                                                                                                                                                                                                        |
| `npm run test --workspace @chalktalk/web -- src/features/voice/speech.test.ts src/features/voice/recorder.test.ts src/features/session/session.test.ts`                                                                                                                                                                                  | **Fresh: 30 passed.** Mocked capture/playback, schemas, cancellation, session delivery/expiry.                                                                                                                                                                                                                     |
| `npm run typecheck`; `npm run lint`                                                                                                                                                                                                                                                                                                      | **Fresh: passed.** No Python static type checker is configured.                                                                                                                                                                                                                                                    |
| Targeted Ruff lint/format and documentation formatting/diff checks                                                                                                                                                                                                                                                                       | **Fresh: passed.** Targeted `ruff check` and `ruff format --check` on 16 changed Python source/test files; Prettier formatting/check on nine documentation files; `git diff --check`. All relative links in those nine docs resolve. Hash comparison confirms no product/config/index changes during this handoff. |
| `npx playwright test tests/e2e/tts.spec.ts tests/e2e/voice.spec.ts tests/e2e/teaching.spec.ts` with `PLAYWRIGHT_BROWSERS_PATH=<repo>/.cache/playwright`, `E2E_BASE_URL=http://127.0.0.1:3011`                                                                                                                                            | **Historical: 10 passed.** Isolated fixture API 8011/frontend 3011, synthetic microphone, real silent MP3 decode/play/pause/resume/ended, mocked provider responses and simulated NotAllowedError. Predates latest server error/learner-repair fixes; no current browser rerun or live speech quality claim.       |
| `npm run build`                                                                                                                                                                                                                                                                                                                          | **Historical: passed during TTS implementation.** Predates final provider-error/learner-prompt fixes. No new build run for this documentation task.                                                                                                                                                                |
| Earlier full backend/frontend/browser suites                                                                                                                                                                                                                                                                                             | Historical checkpoint-specific results below; **not** a current full-suite acceptance claim. Current work deliberately used focused checks.                                                                                                                                                                        |

Initial uv/PyPI access failed under sandbox restrictions; raw audio input avoided a new multipart dependency. Existing repository Playwright cache was required; default user cache lacked the executable. Live external diagnostics required reviewed network access. These were environment/tool constraints, not successful provider integrations. No staging, deployment or new user-server restart happened in this handoff.

### Known bugs, limits and unresolved decisions

- Latest observed teaching failure: both candidates set `misconception=suspected` with a quote but no description. Focused repair and field-description guidance now pass mocked regressions; live recovery remains unverified. Description presence/minimum length is validated, but there is no separate whitespace-only description rejection. Do not invent student evidence or loosen publication validation.
- Redundant ensures/already-active highlights compile to no operations. Repeating a delivered concept with continuation `continue` then fails `no_teaching_progress`. Prompt guidance is improved but cannot guarantee coherent/evolving generated lessons. Suspected-description enforcement at the provider schema level remains an unresolved compatibility choice; conditional schema features must be verified before relying on them.
- The captured first-segment array failure used eight cells at columns 0–4 then repeated 0–2 in the same row. Both attempts collided at action 5; bounds were correct and lower rows were free. Diagnostics and wrapping guidance were improved, without silently moving objects. Full boards still legitimately reject. Latest live repair is unverified.
- Deterministic graph/traversal visuals do not prove narration truth; earlier DFS narration named the wrong frontier/top item. General mathematical truth, multilingual teaching quality and exact phrase validators remain limits. Never substitute authored lessons for a failed live request.
- A failed generated turn preserves committed objects/evidence. There is **no dedicated same-segment generation-retry API/UI**; existing retry controls cover ambiguous transport mutations, while another Ask creates a new turn using retained scene/check state. Do not describe this as lossless resume of the failed segment.
- TTS is blocked until the intended voice/account is eligible. No automatic voice/model switch, subscription upgrade or new paid request is authorized merely to clear that blocker. Generic configured key/voice presence is insufficient evidence.
- Original and normalized alignment remain separate; Unicode/grapheme mapping, backend decoded-duration probing, captions/pace controls, precise anchors and partial-prefix acknowledgement need later scoped decisions. Browser validates decoded duration, but does not yet check every timestamp against it. Stop does not undo an already submitted whole-step delivery; restart of a pending partial clip begins from its start.
- Silent-audio browser tests are not pronunciation or real permission-policy acceptance. No independent STT VAD exists, so empty results are handled but nonempty silence hallucinations require user review. No keyless prerecorded voice demo is shipped; keyless **text** fixtures remain supported.
- Deployment, authentication, persistent storage, Qdrant, PDF retrieval and M4+ remain out of scope. Existing cache/privacy limits in D33/D34 are accepted; no disk audio or retained personal transcripts should be added for debugging.

### Exact next implementation task

**Close the observed first-answer assessment failure, without starting M4:** confirm/preserve the current non-secret provider settings, restart FastAPI to load the latest repair, and replay the failed delivered-check answer. Inspect only the resulting sanitized rejection if it persists. Fix the exact `learnerUpdate.description`/evidence generation boundary with the smallest provider-compatible constraint or repair change, retaining canonical schemas, exact quote/message linkage and the single-repair ceiling; run `tests/test_teaching_progression.py -k invalid_student_evidence`. If replay succeeds, record that live evidence and stop instead of adding speculative features. Actual student quotes/raw diagnostics must remain local/untracked.

Independent TTS acceptance prerequisite: obtain the intended valid/account-accessible voice ID and resolve any 402 restriction with user input; then one authorized short narration can verify the timestamp endpoint. Do not silently choose a voice or infer that a corrected ID resolves billing. This is a separate blocker, not permission to implement synchronization.

### Git review and non-obvious continuation context

HEAD at handoff is `677d939` (`docs: record M2 handoff and verification gaps`). The workspace already contains the entire uncommitted M3 slice plus targeted teaching fixes; **the index is empty**. `git diff --stat` excludes untracked voice services/components/contracts/fixtures/tests, so include `git status`/`git ls-files --others --exclude-standard` when reviewing the intended feature commit. Do not recreate the feature because it is not committed yet.

Reviewed changed/untracked files contained no exact configured credential-value matches. `.env` and `.cache/` are ignored; no credential/runtime audio paths are tracked. Ignored diagnostics may contain student material and are not portable acceptance fixtures. The two learner-description failures, eight-cell placement rejection and TTS HTTP statuses are recorded as sanitized conclusions above; a new clone may not contain the raw local evidence. New browser data is authored/synthetic only. No files were staged. Review is scoped to this change set and checks; it is not a blanket security audit or full regression acceptance.

Suggested message for the complete pending feature change: `feat(voice): add STT and timestamped TTS`. Include the related planner/error stabilization in its body or a separate reviewed fix commit; do not use a documentation-only subject for the entire code change. Never stage `.env`, `.cache/`, logs, recordings or unrelated edits.

## Historical implementation and evidence log

## M3 testing: missing misconception description - 2026-11-30

Recovered both attempts of the reported `invalid_student_evidence` failure from ignored local diagnostics. The exact underlying rejection was `A suspected misconception needs a description`: both candidates had an evidence quote and `misconception=suspected`, but no description. The generic repair mapper bundled this with unrelated answer-linkage failures and even suggested omitting an assessment that a first answer requires. No student quote or raw plan was printed/copied into tracked files.

Targeted fix: preserve the validator/evidence rules and one-repair budget, but give this exact failure path `learnerUpdate.description` and focused repair guidance: explain only a quote-supported misconception, or retract the unsupported suspicion with misconception=null. Keep required answer assessment/message ID/exact quote. The provider field description now explicitly states that suspected requires a nonblank description. Canonical schemas, model settings and teaching state logic are unchanged. Focused regressions cover an invalid first assessment repaired into a valid answer across existing scenarios. Verification from apps/api: `.venv/Scripts/python.exe -m pytest -q tests/test_teaching_progression.py -k invalid_student_evidence --tb=short`: **4 passed, 10 deselected**; targeted Ruff lint/format and diff check passed. Exact next task: restart FastAPI and replay the failed check answer, checking whether the configured model follows the focused repair; no live replay or later milestone was performed here.

## Live TTS voice-not-found follow-up - 2026-11-30

The user's repeated frontend 502/generic provider-error report was investigated against current local settings. A fresh authored “Hello.” timestamped request now returns **HTTP 404 / `voice_not_found`**, rather than the previous 402. No audio was returned. This confirms the currently configured voice ID is not found by ElevenLabs; it does not prove a valid voice would resolve the earlier payment restriction. The local backend health probe was unavailable from the tool context, so its loaded settings cannot be asserted. No credentials, audio or raw error body were printed/saved and no voice/model/billing settings were changed.

Upstream 404 now produces sanitized `tts_configuration_not_found` guidance naming ELEVENLABS_VOICE_ID (ID, not name) and ELEVENLABS_MODEL, retaining application 502 semantics for invalid upstream configuration. Focused mocked provider-error regressions and Ruff checks passed. Exact next task: enter the intended account-accessible voice's actual ID, restart FastAPI, then test one short narration; resolve any subsequent account-access/payment rejection separately.

## Live TTS payment rejection - 2026-11-30

Investigated the user's generic “Tutor audio provider failed” report. Local Settings confirm a nonblank key/voice and Flash v2.5. One real timestamped synthesis request containing only the authored text “Hello.” returned **HTTP 402 / `payment_required`**, with neither audio nor alignment. This proves an upstream payment/access rejection, not a playback decode failure. Read-only subscription and voice lookups both returned 401, so depleted credits versus paid-only voice access is not established. No credentials, account payloads or student narration were printed/stored. Sandbox network failure was resolved through reviewed network access; no provider configuration or billing change was made.

The TTS service now maps upstream 402 to `tts_payment_required` with fixed actionable plan/credits/voice-access guidance, rather than masking it as generic 502. Text fallback and existing validation remain unchanged. Targeted mocked payment/provider-error regressions and Ruff checks pass; no second live synthesis was attempted. Exact next task: verify the ElevenLabs account's credits and selected voice eligibility, resolve the account restriction or explicitly choose an eligible voice, restart the backend for the clearer error, then retry one short narration. No synchronization work is authorized by this diagnosis.

## Current handoff - M3 timestamped TTS and sequential playback - 2026-11-30

This explicitly requested M3 TTS slice supersedes older current-task statements below. Delivered reusable `TTSService`, `POST /api/voice/synthesize`, strict additive synthesis request/response schemas/shared fixtures, backend-only voice/model/language settings, and optional opt-in memory LRU/TTL caching. Reused existing locked httpx2; no dependency/model/.env changes. Official ElevenLabs documentation confirms `/v1/text-to-speech/{voice_id}/with-timestamps`, `audio_base64`, original `alignment` and nullable `normalized_alignment`; both character/timing sets are preserved separately. Detailed limits, fields, privacy and manual acceptance are in [docs/voice-output.md](docs/voice-output.md), with rationale in D34.

Frontend `SpeechPlayer` supports play/pause/resume/stop, blocked-playback recovery, request cancellation, stale-result rejection, duration bounds and object-URL cleanup. `LessonAudio` follows only the canonical next segment, acknowledges each whole segment **after its audio ends**, then plays the next incrementally generated segment. Text delivery remains available after stop/failure. Session/turn/epoch replacement, expiry, unmount and pagehide stop local work. This is coarse whole-step delivery, not M4 synchronization; there are no character-to-drawing timers or partial-audio acknowledgements. Existing M2 quality issues remain independent, and no later milestone started.

Checks executed from `apps/api` using `.venv/Scripts/python.exe`: `-m pytest -q tests/test_tts.py tests/test_voice.py tests/test_health.py --tb=short` **50 passed** (19 new TTS checks); `-m app.export_contracts --check` all eleven schemas match; targeted Ruff lint/format passed. From repository root: `npm run test --workspace @chalktalk/web -- src/features/voice/speech.test.ts src/features/voice/recorder.test.ts src/features/session/session.test.ts` **30 passed** (13 new playback/schema/lifecycle checks); typecheck and lint passed. Browser command with isolated fixture API 8011/frontend 3011 and existing `.cache/playwright`: `npx playwright test tests/e2e/tts.spec.ts tests/e2e/voice.spec.ts tests/e2e/teaching.spec.ts` **10 passed**, including two new TTS journeys. Browser tests use authored silent MPEG frames generated in memory and mocked synthesis; actual Chromium MP3 decode/play/pause/resume/ended and sequential delivery passed. One `NotAllowedError` is simulated, so real-world autoplay policies remain a manual check. No paid API call or student recording was used. No full suite ran for this slice.

Remaining limits: actual ElevenLabs account/voice/model availability, multilingual pronunciation, natural normalization/timestamp accuracy and physical-device autoplay still need live review. Alignment is structurally validated, not yet mapped to Unicode/grapheme narration anchors. Decoded media duration is checked only in the browser. Stop does not undo whole-step delivery already submitted; partial-prefix reconciliation remains future work. The cache is disabled by default, classroom synthesis never opts in, and application retention differs from ElevenLabs account retention. Text fixtures remain keyless; no fake speech is presented as live synthesis.

Production `npm run build` passed. Final targeted lint/schema/diff checks passed. Blank optional voice configuration is normalized to absent, preserving keyless startup from `.env.example`. Task-owned fixture servers were stopped; no user runtime was restarted or modified.

Exact next task: configure an accessible ElevenLabs voice/key, restart the backend and execute the English/Hindi/Hinglish manual acceptance checklist in docs/voice-output.md across two short teaching segments. Record sanitized voice/model/device/latency/quality conclusions. Do not implement precise whiteboard synchronization automatically.

## M3.1 explicit-slot layout repair - 2026-11-30

Recovered the reported failure from local ignored diagnostics: both attempts created eight array cells, using `(row=0,column=0..4)` then repeating columns `0..2` on row zero. `visualActions.5` therefore requested the first occupied slot. The partial commands confirm five ordinary 180×96 cells at x=24/248/472/696/920, y=24; labels are contained 156×64 bounds. The sixth cell collides correctly. Eight cells fit across two logical rows; this was neither canvas exhaustion nor an incorrect bounding box. The one repair repeated the same placements because its generic hint lacked the requested slot, dimensions and safe alternatives. Diagnostic contents remain private/untracked; no live replay was performed.

Targeted fix: preserve explicit-placement rejection and every collision/bounds check, but report requested slot/dimensions and up to six safe logical alternatives from the current private candidate scene. Prompt now explains the five-column limit, distinct slots and wrapping/smaller examples. No existing object moves, automatic fallback for explicit placement, schema/canvas/model/dependency change or M3.2 work. An authored regression reproduces the captured collision, then verifies a wrapped eight-cell layout and unchanged committed positions after a later blocked placement.

Focused verification from `apps/api`: `.venv/Scripts/python.exe -m pytest -q tests/test_visual_compiler.py::test_repeated_explicit_slot_reports_free_space_without_moving_objects tests/test_visual_compiler.py::test_generic_ensures_update_existing_objects_without_repositioning tests/test_visual_compiler.py::test_failed_compilation_does_not_reserve_keys_even_after_partial_local_work tests/test_openrouter.py::test_array_noop_repair_uses_committed_scene_and_preserves_state --tb=short`: **13 passed**. Targeted Ruff lint/format passed. No full suite or live inference ran. Exact next task: restart the API and replay the reported first request, inspecting any repair for unique logical placements and coherent array narration. Prompt compliance remains unverified live.

## M3.1 targeted visual-prompt stabilization - 2026-11-30

The user reports M3.1 complete and requested only two prompt fixes; no M3.2 work is authorized. Existing speech changes remain intact. This entry supersedes older next-task statements for this scoped stabilization.

Code-level cause: `VisualCompiler.ensure` suppresses identical updates and repeated active highlights. `TeachingService.prepare` rejects a live continuing segment with no compiled operations when its teaching concept is already in delivered `introducedConceptIds`, raising `no_teaching_progress` at `visualActions`. The model already receives committed board objects, catalog content, completed segments, concepts and lesson objectives. The planner's isolated-box example and unqualified graph-start wording did not demonstrate evolving arrays; generic repair did not explain the no-op mechanism or how to compare the candidate to committed state. The user's exact live response was not captured in this task; mocked service tests reproduce the reported failure mechanism without claiming an exact live replay.

Changed only the OpenRouter planning/repair prompt, focused regressions and documentation. A generic two-segment array example uses addressable cells, stable keys, logical alignment, in-cell pointer/range markers and changed focus; graph-start wording is now graph-specific. No question matching or algorithm implementation was added. Failure-specific repair retains the exact code/path/hint and points to committed catalog/board highlight state and delivered concepts/objectives. It prohibits redundant ensures, fake highlight progress and concept renaming. Genuine narration-only clarification already supported by the architecture is tested; validation, schemas, state transactions and the single-repair ceiling remain unchanged.

Focused verification: `python -m pytest -q tests/test_openrouter.py tests/test_visual_compiler.py::test_repeated_ensure_is_an_actual_noop tests/test_visual_compiler.py::test_generic_ensures_update_existing_objects_without_repositioning tests/test_visual_compiler.py::test_failed_compilation_does_not_reserve_keys_even_after_partial_local_work tests/test_semantic_graph.py::test_semantic_graph_crosses_real_provider_service_and_delivery_boundaries --tb=short` from `apps/api` using `.venv/Scripts/python.exe`: **41 passed, 1 skipped** (optional live smoke). Covers exact no-progress repair, rejection after exhausted repair, genuine narration-only clarification, multi-segment array IDs/geometry/pointers/highlights, failed-generation state preservation, and existing graph/equation/plot flows. No full suite or live inference was run. Prompt-only changes do not establish semantic correctness of arbitrary generated array lessons.

Exact next task: replay the reported array lesson with the currently configured model after restarting the API and review diagram continuity, narrated pointer/range agreement and repair behavior. Preserve model settings; do not proceed to M3.2 automatically.

## Current handoff - M3 speech-input subset - 2026-11-30

This section supersedes older milestone/next-task statements below. The user explicitly requested M3 speech-to-text despite the still-open M2 narration-quality gate. Implemented only that subset. M3 as a whole is incomplete; tutor speech, alignment, synchronization, voice-command execution and audio-prefix interruption reconciliation remain future work. M2 narration defects and the unverified local Gemma `:free` selection remain unchanged; `.env` was not edited or logged.

Delivered:

- MediaRecorder push-to-talk with pointer and Space/Enter gestures, assistive activation, recording/permission/processing/error status, cancel, 25-second automatic stop, microphone track cleanup and stale permission/upload protection. Same-origin audio requests have a 30-second deadline. Session/turn/language changes unmount and cancel the old voice scope.
- `POST /api/voice/transcribe` accepts raw WebM/Ogg/MP4/M4A/WAV bodies, validates MIME/container signatures and a 2 MiB bound, rejects unapproved Origins and limits upload time. Existing text routes keep their prior body limit. No recordings or temporary audio files are stored.
- Backend-only Sarvam REST adapter: fixed HTTPS destination, secret header, documented Saaras v4 default (explicit v3 option), en-IN/hi-IN transcribe and automatic-language codemix for Hinglish. Two active provider calls per process, 20-second transport/22-second outer timeout, no hidden retry/model/fixture fallback and sanitized provider errors. Empty recognized text signals silence; no independent VAD or protection against nonempty recognition hallucinations is claimed.
- Recognized transcript is visible and editable in the existing question field. Ask retains existing session/check routing and teaching validation; typed fallback remains operational without speech credentials. Live STT is explicitly disclosed even with fixture teaching. Pydantic/Zod plus `voice.v1` and shared authored valid/invalid fixtures guard the new boundary.
- No Sarvam SDK was installed beforehand. Reused installed/locked `httpx2==2.16.2` for documented multipart REST; promoted it to runtime dependencies without changing resolved versions. `uv lock --check --offline` passes. An initial attempt to add multipart support could not access PyPI; raw-body input avoids needing that dependency and disk spooling. No escalation, user permission or unresolved install is required.

Verification executed this task (API commands from `apps/api`; npm/Playwright from repository root):

| Command                                                                                                       | Result                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.\.venv\Scripts\python.exe -m pytest -q`                                                                     | **260 passed, 3 skipped**; optional live tests skipped. Includes 23 new mocked speech tests.                                                                                     |
| `npm test`                                                                                                    | **127 passed, 1 skipped**; includes 11 new recorder/wire/lifecycle tests.                                                                                                        |
| `npm run typecheck`; `npm run lint`                                                                           | Passed.                                                                                                                                                                          |
| `.\.venv\Scripts\python.exe -m ruff check app tests`                                                          | Passed.                                                                                                                                                                          |
| `.\.venv\Scripts\python.exe -m app.export_contracts --check`                                                  | All nine schemas match.                                                                                                                                                          |
| `uv --cache-dir .cache/uv lock --check --offline`                                                             | Passed; all existing locked versions retained.                                                                                                                                   |
| `PLAYWRIGHT_BROWSERS_PATH=<repo>/.cache/playwright`, `E2E_BASE_URL=http://127.0.0.1:3011`, `npm run test:e2e` | **20 passed**, including three new voice journeys. Isolated fixture API on 8011 and frontend on 3011; real Chromium MediaRecorder with synthetic microphone, mocked recognition. |
| `npm run build`                                                                                               | Production build passed.                                                                                                                                                         |

Initial browser launch used the absent default browser cache; rerunning against the existing repository cache worked. Initial voice/full-suite browser checks exposed ambiguous global status/alert selectors; scoping them to voice/backend status fixed the tests, with all 20 passing afterward. No live provider call, physical microphone recording or personal audio was used. These checks do not establish Sarvam account/model availability, latency, multilingual terminology accuracy, Safari/mobile capture or silence-hallucination behavior. Manual device/language/failure checklist is in [docs/voice-input.md](docs/voice-input.md), explicitly pending human execution. Browser/service fixture evidence does not establish M2 narration correctness.

Important files: `apps/web/src/features/voice/{recorder.ts,voice-input.tsx,recorder.test.ts}`, session `classroom.tsx`, `apps/web/next.config.ts`, `apps/api/app/{api/voice.py,providers/sarvam.py,schemas/voice.py}`, `tests/test_voice.py`, `contracts/voice.v1.schema.json`, `fixtures/voice.json`, `tests/e2e/voice.spec.ts`. D33 records transport/ownership choices. README, PROJECT, ARCHITECTURE, ROADMAP, AGENTS and environment example reflect the subset.

**Exact next task:** with backend Sarvam credentials configured, execute the manual microphone checklist on the target device for English, Hindi and Hinglish; record sanitized actual recognition/teaching-submission results and remaining failures. Do not claim full M3 or begin tutor speech/synchronization automatically. Existing M2 narration correctness remains a separate unresolved task.

## Independent-session handoff - 2026-11-30

This older section retains the M2 configuration/quality investigation handoff. The current M3 speech-input section above supersedes its milestone and next-task statements. Sections below are chronological evidence history; older pass counts and model selections are not current acceptance claims.

### Current milestone and repository state

M0/M1 are implemented and previously verified. Current work remains **M2 / original M2.1 interactive text teaching**, specifically live graph lessons and narration correctness. M2 is **partially complete**: visual execution succeeds in recorded live BFS/DFS runs, while narration can contradict the deterministic traversal. M3-M9, voice synthesis, audio synchronization/interruption reconciliation, document retrieval and deployment are not implemented by this work.

At handoff start the working tree and index were clean. HEAD was `2f0ea17` (`done with whiteboard engine`), which already includes the M2 implementation despite its commit title: 134 files changed in that commit. Do not infer an M1-only codebase from the subject or redo the committed M2 slice. This handoff changes documentation only; nothing is staged.

### Actual local configuration versus tested configuration

A safe Settings inspection during this handoff returned:

```dotenv
APP_MODE=live
TEACHING_PROVIDER=openrouter
OPENROUTER_MODEL=google/gemma-4-31b-it:free
OPENROUTER_UPSTREAM=auto
OPENROUTER_REASONING=disabled
TEACHING_DIAGNOSTICS=true
```

The user requested Gemma 4 31B. An earlier edit selected the paid `google/gemma-4-31b-it`; the local file has since been changed to `:free`. Preserve the current user-selected value. **No successful live Gemma request or account/billing state has been verified.** Recorded successful graph runs used `nvidia/nemotron-3.5-lightning`, Fireworks, reasoning disabled, before the switch. A historical Gemma free comparison returned HTTP 404 under earlier strict settings; that is not a compatibility verdict for the present `auto` configuration. A running server may retain old settings until restarted; a working response does not identify its actual model or cost.

Code and `.env.example` defaults remain Nemotron/Fireworks; runtime environment overrides them. `.env` and `.cache/` are ignored and untracked. Never stage them or infer paid/free use from prior UI output. Provider structured-output requirements remain strict, with no silent model/fixture fallback.

### Completed work

- Temporary REST sessions, turn IDs/epochs, bounded generation, incremental text delivery, committed-board context, lesson metadata, exact server-derived visual cues and canonical Pydantic/Zod validation are implemented. Fixtures are explicitly labeled and work without live credentials.
- Server-owned pending checks, automatic frontend answer linkage, explicit separate-question intent and rejection of consumed/superseded checks are implemented. Live first-answer segments require quote-linked provisional learner evidence. Queued/failed output does not commit board state, graph bindings or student evidence.
- The generic visual compiler maps keyed node/text/equation/plot/connect/highlight/traversal intents to existing drawing commands. Reuse preserves IDs and geometry. No-op ensures/highlights do not manufacture visual progress. Labels have measured glyph padding; current traversal focus replaces blanket highlighting.
- Blocked straight edges can use bounded deterministic orthogonal routes composed of existing lines and a final directed arrow. One semantic edge retains all primitive IDs for reuse/highlighting. Routing does not reposition existing nodes, and genuinely impossible routes still fail.
- The graph-only semantic layer accepts graph/node/edge IDs, labels, direction, start, strategy and layered/grid preference. It plans a complete bounded graph on private state through existing visual actions before delivery. Later segments advance one computed traversal frame without asking the model for coordinates, new visited-node copies or step numbers. BFS/DFS keyword detection selects a capability/strategy; graph topology and narration remain model-generated, not authored live fallbacks.
- Opt-in OpenRouter rejected-plan diagnostics retain raw output, compiled/partial commands, validation stage and full loc/type/msg errors under `.cache/teaching-diagnostics/`. Request context is not saved; configured credentials and exact unrelated history strings are redacted. Default is off; current local override is on. Raw generated text can still contain student material, so these local artifacts must remain untracked.

### Partial completion, bugs and limits

- **Narrative truth is the main open bug.** In a live DFS frame with frontier `[D, E, C]`, the next processed item is D, but the model described C as the stack top/next item. Some BFS narration also describes an earlier frame. Deterministic visuals/highlighting were correct; this is not an accepted complete educational experience. `frontier` is stored in next-to-process-first order; make that convention explicit when investigating the next task.
- The reported `invalid_schema at data` incident was never recovered or reproduced live. The first captured reproduction instead failed with `visual_layout_full` at `visualActions.1`: new duplicate visited-node boxes requested occupied logical cells. A separate synthetic diagnostic regression proves that full data-level canvas-bound errors are captured; it does not establish the original incident's cause.
- Semantic intro graphs support 3-5 nodes, 2-6 edges, unique IDs up to 24 characters, labels up to five code points and reachability from the start. They reject duplicate/self/unknown edges. Only one graph per lesson is currently consumed by this layer. General topology editing, graph-specific edge-emphasis instructions, multiple simultaneous semantic graphs and arbitrary graph lesson routing are not implemented. Deleted graph primitives are detected; arbitrary same-ID edits are not comprehensively audited. Use a fresh lesson for topology changes.
- The router caps its grid/search at 50,000 points/states and a returned edge at eight segments; existing command, canvas, scene and session budgets still apply. Dense/full boards can legitimately fail. Raw non-graph intents retain their existing limitations.
- The eight canonical/provider-intent schema exports remain unchanged. SemanticGraph is a backend-only Pydantic/provider projection, not a new browser wire contract. Canonical SegmentPlan/TeachingContext and drawing commands remain the browser boundary.
- Exact phrase/purpose validators are still present. The OpenRouter adapter inserts the spoken reason and derives a compatible batch cue. There has been no segment/audio synchronization redesign and no relaxation of geometry, bounds, source, reference or traversal validators.
- One model repair remains the maximum, with existing provider worker/time/turn bounds. No multi-agent runtime, fine-tuning, new dependency or automatic provider fallback was added.

### Important files

| Area                     | Files and responsibility                                                                                                                                                                                                                                                                             |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Graph semantic boundary  | `apps/api/app/schemas/semantic_graph.py`; `apps/api/app/services/semantic_graph.py`: graph definition validation, graph-scoped layout, stable bindings, next-frame context and deterministic advancement                                                                                             |
| Existing visual engine   | `apps/api/app/schemas/visual_actions.py`; `apps/api/app/services/visual_compiler.py`; `connector_routing.py`; `graph_facts.py`; `text_layout.py`: reusable intents, canonical compilation, fixed-obstacle routes, BFS/DFS facts and label estimates                                                  |
| Provider and diagnostics | `apps/api/app/providers/openrouter.py`; `providers/teaching.py`; `services/teaching_diagnostics.py`; `app/config.py`; `.env.example`: structured output, bounded repair, opt-in evidence and configuration                                                                                           |
| Session authority        | `apps/api/app/services/teaching.py`; `app/schemas/teaching.py`; `app/api/teaching.py`: question/check lifecycle, context, validation, publication and delivery-only commits                                                                                                                          |
| Frontend                 | `apps/web/src/features/session/{classroom.tsx,store.ts,schema.ts}`; `features/board/object-view.tsx`: current-check UI, Zod payloads, existing board renderer and text ink padding                                                                                                                   |
| Regression evidence      | `apps/api/tests/{test_semantic_graph.py,test_connector_routing.py,test_openrouter.py,test_teaching_progression.py,test_visual_compiler.py,test_visual_contract.py}`; `apps/web/src/features/session/{live-graph.test.ts,visual-compiled.test.ts}`; `tests/e2e/{teaching.spec.ts,whiteboard.spec.ts}` |
| Authored contracts/data  | `contracts/*.schema.json`; `fixtures/visual-actions.json`; `fixtures/visual-compiled.json`; `fixtures/evaluation/{teaching-questions.json,interaction-questions.json}`; `docs/teaching-actions.md`                                                                                                   |

### Commands actually executed and results

These are prior implementation-turn executions on the committed code, not freshly rerun tests during this documentation handoff. Run API commands from `apps/api`, frontend commands from repository root unless stated otherwise.

| Command                                                                                                                                                                                                              | Actual result and scope                                                                                                                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.\.venv\Scripts\python.exe -m pytest -q tests/test_semantic_graph.py tests/test_connector_routing.py tests/test_openrouter.py tests/test_teaching_progression.py --tb=short`                                        | **45 passed, 2 skipped**. Latest targeted backend gate; covers graph layout/traversal, service/delivery boundary, impossible-route atomicity, diagnostics/redaction, legacy provider paths and answer lifecycle.                                                                                          |
| `.\.venv\Scripts\python.exe -m app.export_contracts --check`                                                                                                                                                         | All eight JSON Schemas matched Pydantic.                                                                                                                                                                                                                                                                  |
| `.\apps\api\.venv\Scripts\python.exe .cache/verify_graphs.py`                                                                                                                                                        | Actual live Nemotron generation through TeachingService and ordered delivery: BFS and DFS each completed six segments with five vertices and an empty final frontier. Vertex positions/IDs remained stable. This local helper is ignored, not a shipped CLI.                                              |
| `$env:LIVE_GRAPH_ARTIFACT="$PWD/.cache/live-graph-lessons.json"` followed by `npm run test --workspace @chalktalk/web -- --run src/features/session/live-graph.test.ts src/features/session/visual-compiled.test.ts` | **13 passed**. Existing Zod/layout checks accepted all recorded live snapshots, stable geometry and exact current-node focus; authored compiled fixtures also passed. This is renderer unit/layout evidence, not a current browser or narration-quality score. Remove the environment variable afterward. |
| Targeted `ruff check` / `ruff format`, `npm run typecheck`, `npm run lint`, `git -c core.safecrlf=false diff --check`                                                                                                | Passed at the latest implementation checkpoint. No backend static type checker is configured.                                                                                                                                                                                                             |
| Earlier `.\.venv\Scripts\python.exe -m pytest -q` / `npm test` / `npm run test:e2e` / `npm run build`                                                                                                                | Historical D30 results: **226 passed, 3 skipped** / **115 passed** / **16 browser tests passed** / production build passed. These predate the final routing/semantic-graph work; do not present them as a full current-state gate. No complete suite/build/browser run followed D31.                      |
| `.\.venv\Scripts\python.exe -m app.evaluate_teaching --mode fixture --output ../../.cache/interaction-fixture-evaluation.json`                                                                                       | Historical authored fixture evaluation **8/8**. Not live model quality evidence.                                                                                                                                                                                                                          |

Failed intermediate checks were corrected before the final targeted gate. Intermediate live semantic trials also failed on invented prerequisite IDs and invalid topology during repair; restricting the private prerequisite schema to delivered concepts fixed that observed prerequisite issue without weakening validation. Final live visual runs had no plan/geometry errors, but human inspection still found incorrect narration.

Local `.cache/verify_graphs.py`, `.cache/live-graph-lessons.json` and `.cache/teaching-diagnostics/*.json` may exist only in this workspace. They are not available from a clean clone and must not be committed. The live artifact lacks model/config provenance fields; attribution to Nemotron comes from the recorded execution before the Gemma switch. Its `passed` flag means successful generation/delivery and complete traversal, **not** correct narration. Earlier seeded-scene live answer smoke success is separate from fully model-generated graph evidence. Old task-server PIDs must never be reused to stop current user processes.

### Documentation-only verification in this handoff

Reviewed the scoped compiler/provider/session sources, current resolved non-secret settings and Git state. `python -m app.export_contracts --check` passed from apps/api; an initial invocation from repository root failed to import app and was corrected by using the API working directory. Scoped Prettier and Git diff whitespace checks pass. No tests, model requests, feature changes, staging or commits were performed in this handoff. The pending diff consists only of nine documentation files; `.env` and local evidence remain ignored. Suggested commit for this documentation-only diff: `docs: record M2 handoff and verification gaps`.

### Unresolved decisions and exact next implementation task

- Verify whether the current `google/gemma-4-31b-it:free` endpoint supports the app's strict structured-output requirements and limits. No model fallback, billing assumption or silent change to the paid ID is authorized by this handoff.
- Decide how to enforce agreement between model narration and deterministic current/frontier/next facts without replacing the teacher with hardcoded lessons. A clear next-first frontier/next-vertex representation is the smallest candidate; content agreement still needs explicit evaluation. Do not alter the traversal algorithm to match incorrect prose.
- Broad multilingual pedagogical acceptance, general graph evolution and whether future protocols need explicit synchronization modes remain open. Current substring validators are not proven to be the source of the reported data error.

**Exact next task:** correct DFS narration/current/next agreement using `graph_context().nextFrame` as the authority, add a focused regression for frontier `[D, E, C]` (D must be next), then inspect one complete BFS/DFS pair on the user-selected model. First perform one endpoint-compatibility check for Gemma free; if it fails, report the precise provider error and stop rather than changing models or increasing repair attempts. Capture any recurring data error with the opt-in diagnostics before modifying its validator. Keep scope within M2; do not start voice or graph-engine rewrites.

## M2 graph diagnostics and bounded semantic compilation - implementation checkpoint (D31)

Added opt-in TEACHING_DIAGNOSTICS (default false) for the selected OpenRouter adapter. Rejected plans write ignored local .cache/teaching-diagnostics JSON with raw model output, compiled/partial commands, stage and full loc/type/msg errors. Request context is excluded; configured credentials and complete unrelated history strings are redacted. Diagnostic regressions capture an exact data-level canvas-bounds error without changing the validator. That synthetic error is not a reproduction of the user's lost data failure.

The first live BFS reproduction instead failed at visualActions.1 with visual_layout_full: the model created new visited-node boxes at fixed logical cells after rendering the original nodes and frontier labels. Both candidates were retained locally. Geometry therefore justified the minimal graph-scoped solution. A 3-5-node semantic graph definition supplies graph/node/edge IDs, start, strategy and layered/grid preference; the existing compiler chooses and validates the whole layout before delivery. Existing line/arrow routing, canonical commands, bounds/reference checks, binding registry and ordered delivery remain in use. Later segments deterministically advance one graph frame, without model coordinates or regenerated vertices. BFS/DFS capability routing selects an algorithm parameter, not an authored graph or narration. Other diagram paths remain unchanged. Unintroduced prerequisites stay forbidden and the private request schema now restricts references to delivered concepts.

Actual final live results: dynamically generated BFS and DFS each delivered six segments (graph plus five traversal frames), reached an empty frontier and preserved vertex IDs/positions. The live snapshots pass the existing TypeScript board/layout checks, including exact current-node highlighting. Targeted backend regressions: 45 passed, 2 opt-in live tests skipped; targeted renderer tests: 13 passed. Python lint, frontend lint/typecheck and canonical schema export checks pass. No exhaustive suite/build/browser run was performed for this backend/test change.

Limitations: the original invalid_schema at data did not recur in this run, so its exact rule remains unconfirmed. The new diagnostics will capture a recurrence. Geometric/traversal execution now completes, but generated narration still sometimes lags the frame or misstates DFS stack order; broad teaching acceptance is NOT complete. Graphs are introductory, bounded, reachable and static after creation; edits/deletions require a fresh lesson. No narration synchronization refactor, extra model retries, dependency or model change was added.

Exact next task: correct narration/frontier-order agreement, particularly DFS, and verify the content of one complete live BFS/DFS pair without increasing retries.

## M2.1 answer progression and visible labels - previous task

Implemented the reported interaction/rendering repairs within M2. The server exposes delivery-owned pendingCheckId; the classroom automatically links the next answer to that check, offers an explicit separate-question mode, hides obsolete answer buttons and clears accepted input. Consumed/superseded checks reject. Omitted intent remains compatible with legacy question callers; explicit auto/answer selects pending-check behavior. Failed or queued output does not consume a check or commit evidence.

The first live answer segment must assess the actual student answer, with the existing quote-linked LearnerUpdate. OpenRouter now requires that field in the root schema, constrains its evidence message ID and, for answers up to 500 code points, its quote. Exact normalized repeated checks and no-op continuations of an already introduced concept receive bounded repair. Check text is not appended a second time when narration already contains a question. These guards do not detect all semantic paraphrases or prove correct assessment.

Node labels now have space for five code points and real glyph padding, including right-triangle containment. The backend mirrors the existing text wrapping estimate and rejects overflowing node labels. SVG text gets two-pixel ink padding. Chromium measured Start, Visit and Queue glyph bounds inside their clipping rectangles; this caught a real font-ascent clipping bug that numeric height checks missed. Ensures/new edges no longer highlight every object; explicit focus remains available, traversal focuses its current vertex, and repeated highlights/unchanged ensures no longer create fake visual work. Existing IDs, locations and edge direction remain preserved.

The OpenRouter prompt now uses one visual-intent teaching policy instead of instructions to generate raw drawing commands followed by overrides. New provider keys use kind prefixes; delivered legacy keys remain valid for their original kind. Calculated traversal previews and nextFacts are distinguished from the committed board. New traversals start at zero and forward steps cannot skip prerequisite states. The compiler is still generic: no BFS question branches or authored live fallback.

Verified: API pytest **226 passed, 3 skipped** (the three credential-gated live tests are normally off); frontend **115 passed**; browser **16 passed** against isolated fixture servers, including automatic answer request linkage and real SVG glyph bounds. Python lint and contract export checks pass; TypeScript/lint/build checks pass. Authored lesson evaluation remains **8/8**. See D30 and docs/teaching-evaluation.md for commands and the new interaction dataset. No backend static type checker is configured.

Live evidence is narrower: the opt-in OpenRouter answer smoke passes with a disclosed authored graph/check followed by a real generated answer, validated evidence and delivery. Initial trials failed because learnerUpdate was constrained but not required; adding it to root required fixed that observed failure. Separate fully generated BFS/DFS trials still showed redundant setup, invalid connection declarations/completion and weak correspondence between narration and computed steps. They are failures, not acceptance. The latest successful live answer smoke does not establish a complete generated lesson or broad multilingual quality. Existing malformed session diagrams are not automatically rebuilt; restart the apps and begin a fresh session when testing these changes.

Exact next task: reproduce a complete generated BFS and DFS lesson plus a student-answer continuation on the configured Nemotron endpoint, inspect the remaining representation/connection and factual-narration failures, and make both pass the interaction criteria before expanding live acceptance or starting M3.

## M2.1 connection reuse correction - previous task

Reproduced three code-level causes of the reported visual_key_conflict with red regression tests: an existing undirected edge was accidentally treated as directed when directed was omitted; reversed endpoint order on an undirected edge was treated as a different edge; and key-only reuse unnecessarily required endpoint declarations. The reported runtime graph was not captured/replayed, so these are reproductions of concrete causes of that error category rather than a claim about the exact hidden model payload.

Connect fields fromKey/toKey/directed are now optional in the private action grammar. For an existing edge, omissions inherit the stored endpoint/direction values. The model can emit connect plus key only to reuse/highlight it. Reversed endpoint order is equivalent only for undirected edges. Original IDs, geometry, layout metadata and stored endpoint order are preserved. New edges still require both endpoint keys and default to directed; genuine endpoint/direction changes on an existing key remain rejected with repair guidance to use key-only reuse or a fresh edge key. No graph mutation or invalid-plan dropping was added. The prompt and schema field descriptions explain those rules.

Verification: three new cases failed before the patch and pass afterward. API pytest: **187 passed, 2 skipped**; regressions also prove explicit direction changes/directed reversals remain blocked, new endpoints remain required and new directed defaults stay compatible. Root npm test: **109 passed**; typecheck and lint passed. The shared graph service/renderer fixture now uses key-only edge reuse and produces the same frozen canonical output, including IDs and geometry. Canonical browser schemas are unchanged; the private visual-actions export was regenerated. Ruff lint/format, eight contract exports, scoped project Prettier and repository diff whitespace checks passed. Build and the full browser suite were not rerun for this backend-only correction; no live provider replay was performed.

The user's running API was inspected read-only: it is Uvicorn without auto-reload. It was not stopped or restarted, preserving the current in-memory board until the user chooses to restart. Restart the backend, refresh and start a fresh session to load this patch. Existing process-held sessions are not migrated. Credentials/model and root .env were unchanged. D29 documents the private-contract semantics.

Remaining limitations: genuinely conflicting edge declarations from the model are still invalid. This patch does not establish full live BFS or multilingual lesson quality, and narration coherence remains a separate quality gate.

Exact next task: after restarting the API, replay a complete live graph lesson with repeated key-only edge reuse and inspect any remaining genuine endpoint/direction conflicts.

## M2.1 generic keyed teaching actions - current task

Implemented the user's requested backend-owned, idempotent visual-action boundary without topic-name branches. The selected OpenRouter adapter now generates ensure_node, ensure_text, ensure_equation, ensure_plot, connect, highlight and traverse_graph actions with lesson-scoped keys. The backend owns IDs, geometry, placement, content updates, edge endpoints, canonical commands and cue compilation. Repeated ensures reuse IDs and positions; content updates use the established update_object grammar. Conflicting kinds/shapes/endpoints, deleted or unknown keys, protected student work, blocked connectors and invalid arithmetic fail before publication. Distinct declared keys remain distinct even when display labels match; there is no unsafe label-only merging.

A session-local key registry commits only with acknowledged text delivery. Pending deltas follow existing publication/epoch checks and never appear as committed model context. The compiler previews against a full private board snapshot passed as a backend-only argument; command journals and binding internals are excluded from the model prompt. The model sees a compact committed catalog plus the current scene. Compiler operations pass existing Pydantic command, scene, teaching, ownership, provenance and reducer validation; the browser receives the unchanged board/SegmentPlan/Zod contracts. A private versioned visual-actions JSON Schema and authored shared compiled fixtures were added. No infrastructure, dependency or renderer replacement was introduced.

Nodes support boxes, circles, triangles, right triangles and diamonds; text/equations/plots update in place. Placement uses the existing 1200x800 bounds and metadata conventions, with logical creation-only rows/columns and conservative collision checks. Python reuses canonical data_bounds/validators/reducer; shared output fixtures run through the existing TypeScript layout inspector and SVG/KaTeX renderer. The compiler does not import or replace the existing frontend layout helpers. See docs/teaching-actions.md and D28 for the boundary and extension rules.

Graph traversal is data-driven: breadth_first and depth_first compute reachable-node order, queue/stack frontier and visited state from supplied ensured nodes/connections, with cycle handling and deterministic neighbor order. Repeated steps reuse the same computed state visuals. Changed graph/start/strategy requires a fresh traversal key. Facts become model context only after delivery. This is not a BFS question special case or a general symbolic-reasoning engine. The live model can still omit appropriate computation actions; freeform narration is not mathematical proof.

An additional generic continuation bug was fixed: an initial topic mentioning a curve can start on an empty scene, and the same original question is not reinterpreted as an existing-object reference after every teaching segment. Explicit references still clarify when missing. The provider now emits one continuation status; isFinal is derived for new intent plans, eliminating inconsistent duplicate completion flags. Legacy explicit full plans remain subject to their original validation.

### Verified results

- API `.\.venv\Scripts\pytest.exe -q --tb=short`: **180 passed, 2 skipped**; opt-in legacy/provider smokes remain skipped by default. New tests cover graph/workflow/geometry/plot/traversal sequences, idempotent keys/updates/positions, delivery-only registry commit, failed partial compilation, stale-epoch/expired deliveries, deleted/unknown/conflicting keys, namespaces, full-length legacy IDs, ownership, blocked/self/changed connections, cycle/disconnected BFS/DFS facts and unchanged legacy behavior.
- Root `npm test`: **109 passed** across eight files. Five new shared-fixture cases replay canonical commands through Zod/reducer, validate layout and render actual SVG/KaTeX. No layout issues were accepted for those fixtures.
- Root `npm run typecheck`, `npm run lint`, `npm run build`: **passed**. API Ruff lint/format: **passed**, 33 files. `python -m app.export_contracts --check`: **passed**, eight exports; canonical browser contracts unchanged and one private visual-actions export added.
- Isolated fixture API 8001 / Next dev 3001, workspace Chromium cache, `E2E_BASE_URL=http://127.0.0.1:3001 npm run test:e2e`: **15 passed**. Temporary fixture servers were stopped. Restored only the Next-generated development type-import paths introduced by this test run; unrelated user edits were preserved.
- Initial live intent trial delivered seven steps but exhausted completion validation on the last; this prompted the single-status provider format. A subsequent unchanged-Nemotron Hinglish service turn completed **four delivered segments**, ending awaiting_answer, with object counts **8,8,8,9**. That run selected no traverse_graph action, so it is not evidence of grounded live BFS correctness.
- Final cold-start production frontend/live API Chromium journey, exact question Explain bfs in graph: **three delivered segments**, **13,19,19 SVG objects**, then awaiting_answer with a comprehension check. This is a completed interactive text turn, not a complete BFS curriculum or a reliability benchmark.
- Shared fixtures have authored provenance; deterministic fixture IDs use a fixed test namespace. Regeneration is explicit via UPDATE_VISUAL_FIXTURES. Root `.env`, credentials and the selected model/upstream were unchanged. Standard logs retain only safe categories/counts. Scoped project Prettier and `git -c core.safecrlf=false diff --check`: **passed**. Unrelated installed skill formatting was left untouched.

Remaining limitations: finite canvas/straight connectors, short shape labels and conservative geometry checks can reject dense diagrams. The compiler respects explicit keys and cannot detect every unnecessary new object declared under a different key. Narration accuracy, model selection of computation actions, cross-language naturalness and broad live acceptance remain unverified. Future M3/M4 partial audio-prefix reconciliation must handle partially applied key bindings; no audio/scheduling/interruption or later milestone work was added.

Exact next task: evaluate complete multi-topic English/Hindi/Hinglish lessons, including whether the model selects grounded computation actions and correctly explains their delivered facts, using the existing evaluation criteria plus the new intent cases.

## M2.1 precise diagnostics and integration repair - current task

Implemented the requested code repair while preserving the selected Nemotron model and root `.env` credentials. Reproduced three previously hidden scene failures through the real planner/service: unprovided source citations, unsupported student-evidence updates and stale object revisions. Added specific code/path/hint feedback for these and the other known session/reducer limits. Schema feedback includes bounded canonical field paths/error types without raw values or unknown extra keys. Final API error codes now preserve the actual rejection category instead of collapsing to provider_failure/invalid_plan. Standard logs contain only provider/stage/code/path/attempt metadata; prompts, keys and rejected plans are not logged.

Unexpected programming errors are reported as teaching_internal_error without a second model call. Unknown validation failures stop as unclassified_validation instead of pretending the model received a useful repair instruction. Coordinator timeouts have their own category. The existing one validation repair, request bounds, board authority and publication checks remain enforced. Repair-exhaustion messages retain their precise rule/path; invalid attempts never publish or commit.

Generation now excludes citations without provided excerpts, learner updates without a linked answer/after the first segment, lesson metadata changes after the first segment and destructive model commands. It observes the remaining command budget and forces final-segment completion. A live run reached five deliveries before exposing model-guessed expectedRevision as the next failure. OpenRouter generation now permits only omitted/null expectedRevision: server base revisions/epochs still own concurrency, and the canonical reducer/wire revision checks remain intact. No invalid revision is stripped from a received plan. Duplicate-visual feedback now points to the actual committed object or earlier create by safe context path, without echoing labels/IDs.

Added explicit configuration for OPENROUTER_MODEL, OPENROUTER_UPSTREAM (Fireworks default or explicit auto/other upstream), and OPENROUTER_REASONING (disabled/enabled/default). Model IDs are bounded provider/model slugs. Defaults remain Nemotron 3.5 Lightning, Fireworks and disabled reasoning; no active model, key or root `.env` was changed. Every route still requires parameter support, with no fallback, schema downgrade or fixture substitution.

### Actual verification

- Red regression run: **7 failed** before repair, covering real source/evidence/revision failures and a programming error incorrectly retried as model output.
- Final API `pytest -q --tb=short`: **151 passed, 2 skipped** (opt-in provider smokes). Regressions cover one successful repair and exhausted repair for each real scene failure; unchanged board before delivery; safe logging/error contents; internal-error single attempt; exact duplicate-object paths; configured routing; state-aware generation constraints and unchanged canonical revision grammar. An initial strict-boolean test expectation was corrected from bool_parsing to the actual bool_type.
- Ruff lint/format: **passed**, 28 Python files. `python -m app.export_contracts --check`: **passed**, seven canonical exports unchanged.
- Root `npm test`: **104 passed**; `npm run typecheck` and `npm run lint`: **passed**. Frontend code did not change, so production build was not rerun for this backend fix.
- Bounded live Nemotron trials identified a stale object revision after five delivered steps and repeated duplicate-visual output. After the final safeguards, a cold-start Chromium journey rendered **three successive segments** (7, 10 and 13 SVG objects), then correctly rejected a repeated visual at operations.2, identifying board.objects.11.id. **No complete live BFS turn passed.** This establishes improved diagnostics/state safety, not teaching reliability.
- A separate comparison-only request to google/gemma-4-31b-it:free with explicit auto upstream/default reasoning returned **OpenRouter HTTP 404** under the strict request settings; no segment was produced, no fallback occurred and the active model stayed unchanged. This candidate is not verified compatible. The official catalog listing alone did not establish endpoint eligibility for this integration.
- Restarted only the verified task-owned local API to load the patch; existing in-memory sessions reset. Scoped project Prettier and repository `git -c core.safecrlf=false diff --check`: **passed**; unrelated installed skills were left untouched. No full fixture browser-suite run, model-quality benchmark, deployment or new dependency was added.

Remaining limitations: Nemotron still produces duplicate visuals despite precise repair instructions; full BFS lesson correctness, queue/visited-node progression, multilingual quality and model-comparison acceptance remain open. Better diagnostics do not establish better model quality. Alternative-model configuration does not establish provider/schema compatibility; HTTP/account/rate failures remain visible.

Exact next task: verify an eligible alternative model's JSON Schema endpoint, then compare a complete BFS teaching turn and contextual object reuse using the new explicit settings. Keep the current default until a replacement has actual acceptance evidence and user selection.

## M2.1 BFS validation fix - current task

Reproduced `Explain bfs in graph` in a fresh Hinglish session. Live output first conflicted on continuation/isFinal, then failed creation ID/semantic requirements. Generic feedback did not identify those rules. Additional attempts exposed missing/mismatched trigger phrases and unsupported actions. One root-level schema-composition experiment produced incomplete envelopes and was removed. A local reload worker also stalled; it was replaced with a clean task-owned API process before final browser checks. Existing temporary sessions reset during that restart.

The OpenRouter generation projection now requires non-null fresh creation IDs and canonical semantic metadata, binds lesson IDs to the current lesson and gives explicit completion guidance. Repairs receive the same bounded rejected candidate plus sanitized, rule-specific feedback; final failures include a safe category instead of only a generic message. The selected model remains `nvidia/nemotron-3.5-lightning`; OpenRouter routing is explicitly pinned to the Fireworks endpoint that documents enforced JSON Schema, with no upstream fallback. HTTP/account failures remain visible.

To remove the unreliable duplication of narration/purpose/trigger text, this adapter asks for one declared visual batch and one model-authored `teaching.visualPurpose`. It places that spoken reason before the explanation when absent and compiles a single exact-phrase cue covering that batch. It never invents the reason, changes commands or IDs, overwrites invalid explicit cues, truncates narration or skips canonical validation. The provider explanation budget is 299 code points plus at most 300 for the reason, fitting the unchanged 600-code-point wire limit. Existing full plans, Gemini, M1, fixture mode, Pydantic/Zod contracts and renderer behavior remain compatible. D26 records this localized provider-format decision.

### Actual verification

- API `.\.venv\Scripts\pytest.exe -q`: **139 passed, 2 skipped** (both opt-in provider smokes). Added red/green feedback regression, reason/cue compilation and no-invention/no-truncation checks, plus four mocked BFS repair/delivery journeys proving no pre-delivery commit and stable IDs on highlight continuation.
- API Ruff lint/format and `python -m app.export_contracts --check`: **passed**; seven canonical exports unchanged.
- Root `npm test`: **104 passed**. `npm run typecheck` and `npm run lint`: **passed**. Frontend code did not change; build was not rerun for this backend fix (the prior provider-switch build passed).
- Live service investigation delivered two BFS steps with seven then five commands before the final adapter refinement. A Fireworks comparison accepted its first five-command step but rejected a duplicate visual in continuation; this remains a quality limitation, not evidence of a full lesson.
- **Final cold-start Chromium checks, exact reported question, default Hinglish:** two separate fresh sessions both reached ready and delivered to the existing renderer, producing **12 and 1 SVG objects** respectively. First session's subsequent generation returned **HTTP 429** after the live investigation burst; second session had no turn error during the check. This is initial Ask/delivery evidence, not a reliability benchmark or complete BFS acceptance.
- Earlier browser failures during refinement and the stalled-reload/session-reset issue are not counted as passing. No credentials or runtime/provider response artifacts were committed. Scoped project Prettier and `git -c core.safecrlf=false diff --check`: **passed**. Unrelated installed skill formatting was left untouched.

Remaining limitations: model content, diagram usefulness, duplicate visuals and full queue/visited-node progression still require live acceptance. Provider rate limits and invalid output can still end a turn visibly after the existing bounded budget. The rejected candidate stays only in the current request's repair conversation; it is not logged, persisted or returned to the browser. No new dependencies, speech, scheduling, PDF or infrastructure work was added.

Exact next task: verify a complete live BFS lesson through queue/visited-node updates and contextual highlights on the same diagram, including a focused comprehension check.

## M2.1 OpenRouter Nemotron provider switch - current task

Implemented the user's explicit provider selection: live teaching now defaults to OpenRouter `nvidia/nemotron-3.5-lightning` using the existing root `.env` server-only `OPENROUTER_API_KEY`. Root credentials were not edited or printed. `TEACHING_PROVIDER=gemini` retains the legacy adapter explicitly; fixture mode remains labeled/keyless. No silent provider/model/free-tier fallback, new dependencies or later milestone features were added.

The OpenRouter adapter reuses the existing teacher prompt, canonical command union, quality/reducer validation, one repair budget, retained worker slots and session/turn lifecycle. Added bounded chat-completion parsing, incomplete/refusal rejection and sanitized actionable HTTP/account/credit errors. The frontend Live label is provider-neutral. Configuration examples, evaluator selection, README, architecture, roadmap and D25 now document the switch.

Actual live investigation: outbound calls in the default tool sandbox failed with WinError 10013, so authorized verification ran outside that socket restriction. OpenRouter accepted the existing key/model. Initial generations were incomplete or failed cue validation, including empty cues, mismatched operation indices and absent phrases. Disabled optional reasoning and supplied required cue/intent generation fields plus a complete tested canonical-command example. Subsequent live service smoke passed; no invalid plan was published or guessed into validity.

### Verification for this provider switch

- API `.\.venv\Scripts\pytest.exe -q`: **131 passed, 2 skipped**; both provider live smokes are opt-in.
- API `RUN_OPENROUTER_SMOKE=1` and `pytest tests/test_openrouter.py -k optional_live -q -p no:cacheprovider`: **1 passed, 17 deselected**, using the real model/key and an authored English binary-search question. Earlier failures informed the documented prompt fixes; this is not a stability benchmark.
- Actual Chromium check against local production frontend/API: **Start session -> Ask -> Show next segment** produced one ready validated segment, one drawing action and one rendered SVG object, with no turn error. A separate page check confirmed the Live teaching label. The initial browser attempt found stopped local servers; task-owned local servers were then started for verification.
- Root `npm test`: **104 passed**; `npm run typecheck`, `npm run lint`, `npm run build`: **passed**.
- API Ruff lint/format: **passed**, 27 Python files; one import-order issue was fixed and lint rerun. `python -m app.export_contracts --check`: **passed**, unchanged canonical schemas.
- Scoped project Prettier and `git -c core.safecrlf=false diff --check`: **passed**. The known unrelated installed-skill formatting issue was not changed. No new full fixture browser-suite run was needed for this transport-only switch; prior fixture browser evidence remains historical.

Limitations: one accepted service segment and one rendered browser action establish basic live integration only. The visual may still be simplistic; full lessons, reliable continuation/contextual reuse, all eight evaluation questions and Hindi/Hinglish quality have not been accepted live. Invalid output can still exhaust the single repair and show a retryable failure. No voice/scheduling/PDF behavior was implemented. Legacy Gemini live access was not tested.

Exact next task: run the existing eight-question evaluation against OpenRouter Nemotron, inspect complete lesson continuations/reused IDs and conduct the documented human conceptual/multilingual review. Refine only failures observed there before claiming broad M2 live acceptance or starting M3.

The sections below retain earlier task evidence; older statements about absent Gemini credentials and unpaid-only verification are historical and superseded by this provider switch.

## M2.1 visual teaching coherence — current task

**Implemented and verified offline: explicit visual intent, delivered prerequisite coverage, speech/label guidance, bounded quality validation and specific repair feedback. Live Gemini comparison remains blocked by absent key/model.** Existing uncommitted work and unrelated skill files were preserved. No dependency, infrastructure, multi-agent orchestration, fine-tuning, paid call or deployment was added.

Review findings: existing examples already had valid incremental action sequences, object reuse and matching published cues. They lacked explicit narrated-purpose links; the gradient axis caption exceeded the new 12-word label criterion; repair feedback was generic and the context glossary was unrelated to some topics. The prompt/fixtures now explain why each visual batch helps before drawing it, preserve technical terms, work through examples progressively and prefer existing-object highlights/updates.

Added optional `TeachingStep` metadata with a concept ID, declared prerequisites and an exact narration span explaining the visual purpose. Context adds topic-specific `teachingFocus` and `introducedConceptIds`, derived only from acknowledged tutor segments in the current lesson. This is tutor coverage, **not** learner mastery. Five authored sequences support current demo topics; other topics remain model-planned with delivered declared prerequisites.

Model-generated visual segments now require explicit matching cues/purpose. Teaching policy rejects missing or out-of-order triggers, duplicate semantic visuals, long board paragraphs, oversized equations, obvious speech markup and skipped declared prerequisites. Existing reducer/schema validation still handles references, actions, geometry, revisions, ownership and provenance. Repair feedback now provides sanitized code/path/hint for a single retry; invalid attempts never publish or commit. Legacy M2 payloads and the M1 whiteboard remain compatible.

### Evaluation and actual verification

The eight-question authored dataset and frozen before/after fixture reports are under `fixtures/evaluation/`. The actual session/delivery evaluation found **0/8 → 8/8 cases passing all newly defined automated criteria**. The baseline failures were explicit purpose coverage in eight cases and a long label in one; existing action order/reuse/cue/terminology checks already passed. This is an offline contract/content comparison, **not** a measured live-model quality improvement. See [docs/teaching-evaluation.md](docs/teaching-evaluation.md) for per-criterion counts, provenance, commands and human-review limitations.

| Check                                                                                          | Actual result                                                                 |
| ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| API `python -m app.evaluate_teaching --output ../../fixtures/evaluation/teaching-refined.json` | **8/8 fixture cases pass**, prompt version visual-coherence-1                 |
| API `.\.venv\Scripts\python.exe -m pytest -q`                                                  | **114 passed, 1 skipped** (opt-in live smoke)                                 |
| Root `npm test`                                                                                | **104 passed**, seven files                                                   |
| Root `npm run test:e2e`, fixture API 8000 / Next dev 3001                                      | **15 passed**, Chromium                                                       |
| Root `npm run typecheck`, `npm run lint`, `npm run build`                                      | Passed                                                                        |
| API Ruff lint / format check                                                                   | Passed, 25 Python files                                                       |
| API `python -m app.export_contracts --check`                                                   | Passed, seven exports; Pydantic/Zod shared fixtures cover new intent spans    |
| Scoped project Prettier and `git -c core.safecrlf=false diff --check`                          | Passed                                                                        |
| Root `npm run format:check`                                                                    | Existing unrelated installed skill formatting failures remain; left untouched |

Tests exercise actionable repairs for unknown references, unsupported/destructive commands, missing/mismatched triggers, duplicates, paragraphs, skipped prerequisites and speech markup, plus bounded retry exhaustion. The actual delivery test verifies that publishing a queued concept does not advance prerequisite coverage. Initial lint/format issues from new code were corrected before final checks. The existing session/board/rendering/browser regressions remain passing.

### Remaining limitations and exact next task

Presence-only checks show GEMINI_API_KEY and GEMINI_MODEL absent. No real model generations or before/after live prompt comparison were possible. The added prompt version, fixture evaluation and mocked repair tests do not establish live quality, model schema compatibility, pronunciation or comprehension. Exact purpose/trigger spans can still be semantically poor, declared prerequisites can omit real dependencies, and brief-label/markup rules are heuristics. Unknown-topic curricula, mathematical correctness, layout quality and multilingual naturalness require human evaluation. No audio or later milestone behavior was implemented.

**Exact next task: configure server-only Gemini key/model, run `python -m app.evaluate_teaching --mode live` against the same eight-question dataset, inspect every failed criterion and the separate human-review checklist in all three languages, then revise the prompt from those actual model failures before starting M3.** Save only safe summaries locally; never commit credentials/private provider data. D24 records the changes and tradeoffs.

## M2.1 — original AI Teaching Engine requirements aligned

**Current implementation: M2.1 interactive text teaching protocol delivered; mocked/fixture/browser acceptance verified. Live Gemini quality/account/schema compatibility remains unverified.** This section supersedes the earlier narrower M2 handoff below. Existing uncommitted semantic/M2 work and unrelated installed skills were preserved. No application dependencies or infrastructure changed; no paid provider call, commit or deployment was performed.

The original requirements are implemented through the existing `/sessions/{sid}/turns` and text-delivery API, rather than a second lesson endpoint. Added lesson ID/topic/objectives/optional outline, segment lesson/turn IDs, phrase cues linked to existing command indices, existing-object/source references, comprehension checks, optional evidence-backed understanding updates and continuation status. Pydantic, TypeScript/Zod and versioned exports share the existing DrawingCommand/BoardDocument/layout definitions. Legacy envelopes still validate with additive defaults.

TeachingContext now includes the current **committed rendered scene**, layout/semantics, student question or transcript text, lesson/topic, recent history, completed acknowledged segments, self-reported proficiency, explanation language, English terminology language, pace, concepts/misconceptions and bounded optional caller-provided excerpts. Queued operations are excluded. A dedicated Gemini system instruction describes progressive teaching, diagram reuse, regional-language terminology, difficulty/checks, visual counterexamples, reference clarification, no executable code and no invented citations. Structured output now contains the actual command array, not an encoded JSON string; one bounded validation repair remains.

| Original M2.1 scenario           | Verified evidence                                                                                                                                                                   |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Binary search in Hinglish        | Three mocked-Gemini/API segments; sorted array → midpoint → target; actual browser rendering with stable IDs and contextual follow-up.                                              |
| Step-by-step Pythagorean theorem | Triangle/side labels → rule → numerical equation; shared renderer/KaTeX, without an upfront complete illustration.                                                                  |
| TCP congestion control           | Simplified exponential-to-linear curve update on the same function object; semantic description resolves and highlights that same ID afterward.                                     |
| Gradient descent analogy         | Quadratic loss valley plus downhill walker; move existing iterate and update its registered connector. This is an analogy, not an optimizer/simulator.                              |
| Contextual diagram question      | Delivered history/completed segments and current topic/scene reach the mocked adapter; follow-up reuses existing objects and lesson ID.                                             |
| Highlight by spoken description  | Text/transcript phrase “curve showing congestion window” resolves a real semantic ID; no speech recognition is claimed.                                                             |
| Misconception correction         | Existing binary-tree rubric adds a visible zero-child leaf counterexample. Separate mocked check replies demonstrate quote-linked provisional model assessments and later revision. |

The frontend displays lesson objectives/outline, starting level, optional topic, delivered comprehension-check reply controls, provided-source labels and provisional model assessments. It continues using the existing Zustand board and renderer. A serialization regression discovered during verification was corrected: omitted command metadata stays omitted through publication/API serialization, so geometry updates preserve semantic meaning instead of clearing it via expanded null defaults.

### Actual verification for M2.1

| Directory | Command/check                                                                               | Result                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Root      | `npm test`                                                                                  | **104 passed**, seven files                                                                               |
| Root      | `npm run typecheck`                                                                         | Passed                                                                                                    |
| Root      | `npm run lint`                                                                              | Passed, zero warnings                                                                                     |
| Root      | `npm run build`                                                                             | Passed                                                                                                    |
| Root      | `npm run test:e2e` with `E2E_BASE_URL=http://127.0.0.1:3000` and workspace Playwright cache | **15 passed**, Chromium; four new progressive renderer journeys plus prior regressions                    |
| API       | `.\.venv\Scripts\python.exe -m pytest -q`                                                   | **101 passed, 1 skipped**; the skipped test is the explicit opt-in live Gemini smoke                      |
| API       | `.\.venv\Scripts\ruff.exe check .` and `format --check .`                                   | Passed; 22 files formatted                                                                                |
| API       | `.\.venv\Scripts\python.exe -m app.export_contracts --check`                                | Passed; seven canonical exports including TeachingContext                                                 |
| Root      | `npm run format:check`                                                                      | Fails on unrelated installed skill files; scoped project formatting passes. Those files remain untouched. |
| Root      | `git -c core.safecrlf=false diff --check`                                                   | Passed                                                                                                    |

Mocks exercise the real Gemini adapter, Pydantic validation, routes and reducers; they do not establish generated teaching quality. Shared valid/invalid M2.1 plan/context fixtures cover cue phrases/coverage, completion, references, sources and language/proficiency bounds across Python and Zod. Rejection tests prove unknown IDs, invented citations, fabricated quotes, tutor-message evidence, unlinked answers and invalid cues cannot publish or commit. Completed response parsing ignores thought/tool output and rejects incomplete/failed envelopes. Existing legacy, semantic, layout and renderer checks remain passing.

The initial new-scene layout test detected a side-label overlap and was corrected through fixture placement before acceptance. Early mocked transport tests exposed optional-default metadata clearing; fixed at serialization boundaries, then the full suites passed. A second Next dev launch found an already-running user server on 3000; that server was preserved and used for browser checks. A task-owned fixture API ran on 8000. No unrelated process was stopped.

### Remaining limitations and exact next task

Both **GEMINI_API_KEY and GEMINI_MODEL remain absent**, verified by presence booleans only. The live test intentionally skips without `RUN_GEMINI_SMOKE=1` plus credentials/model. The full constrained drawing/layout union may hit provider schema complexity limits; actual account/model support, geometry quality, multilingual teaching and live latency/cost need evidence. No silent fixture fallback is implemented.

Demo lessons and follow-up branches are authored examples, not arbitrary-question understanding. Deterministic description matching is bounded label/role/text matching and clarifies ties; broader live language interpretation is unverified. Model understanding estimates require explicit delivered-check replies and literal student quotes, and remain provisional/revisable rather than independently proven correctness. Provided excerpt citations validate document/page/chunk labels only; source authenticity and faithfulness are not established. PDF parsing/retrieval remains M6. Raw model drawings are bounded/validated but not automatically laid out. Voice synthesis/capture, phrase-to-audio alignment, interruption scheduling/reconciliation and M3+ remain unimplemented. Sessions remain ephemeral and single-process.

**Exact next task: configure server-only GEMINI_API_KEY/GEMINI_MODEL and explicitly run the M2.1 live smoke test, then review the seven scenario outputs and English/Hindi/Hinglish quality against the same validation/rendering gates before starting M3.** From `apps/api`, use `$env:RUN_GEMINI_SMOKE='1'; .\.venv\Scripts\python.exe -m pytest tests/test_teaching_m21.py::test_optional_live_gemini_smoke -q`; remove the flag afterward. The test uses safe authored input and does not save provider payloads.

See D23, ARCHITECTURE's M2.1 protocol section and ROADMAP for the implemented boundaries. All sections below are earlier task evidence.

## Historical M2 development — text teaching delivered, live verification pending

**Current status: M2 implementation and keyless acceptance delivered. M2 live Gemini compatibility remains unverified; M3–M9 have not started.** This section supersedes the historical handoff below. The user authorized the next incomplete milestone; inspection confirmed M0/M1/layout/semantic code and the existing uncommitted refinement. Those changes were preserved. No application dependencies, deployment, commits or paid provider calls were added/performed. Unrelated `.agents/skills` and `skills-lock.json` appeared during this task and were left untouched.

Delivered:

- Bounded, single-process FastAPI session/turn resources, preferences, question/status polling and ordered whole-text-segment delivery. Locks, UUID retries, revisions/epochs, scoped turn lookup, admission limits and expiry are executable. Polling never counts as delivery or renews idle retention.
- One next validated short segment at a time. Future board operations remain projected until the client acknowledges the server manifest. Final delivery releases the turn. Existing reducers, board schemas, SVG renderer and Zustand board store are reused; create aliases/command IDs are reserved before publication.
- Explicit Demo/Live classroom with Hindi/Hinglish/English preferences, binary-tree/Pythagoras examples, delivered transcript/checks, stored pace/caption preferences, recovery and start-fresh controls. No audio or timing claim. Tree fixture geometry is authored through existing layout helpers; its provenance is regression-tested.
- Bounded explain/highlight/remove intents for left node, second equation and right subtree. Clarify missing/tied targets, disconnected/cyclic/multi-parent hierarchies, protected ownership and oversized target sets. Enumerate subtree nodes and explicit attached edges/labels before erase. Identity remains stable.
- Student-message-linked binary-tree misconception rubric: a disclosed wrong claim triggers targeted remediation/check and developing/weak/suspected state; explicit corrected reasoning revises it to demonstrated/dismissed with both evidence IDs. The same evidence gate applies in live mode. Arbitrary provider mastery assertions, tutor output, silence and language preference cannot establish learner evidence.
- Gemini structured-output REST adapter, one application-validation repair, bounded timeouts/actual transport slots, sanitized errors and no fixture fallback. Server-only optional key/model settings; no default model/account compatibility claim. Canonical session/turn/segment-plan JSON Schemas, explicit Zod counterparts and shared valid/invalid fixtures.

### Verification from this task

| Directory | Command/check                                                                             | Actual result                                                           |
| --------- | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Root      | `npm test`                                                                                | **102 passed**, six files                                               |
| Root      | `npm run typecheck`                                                                       | Passed                                                                  |
| Root      | `npm run lint`                                                                            | Passed, zero warnings                                                   |
| Root      | `npm run build`                                                                           | Passed                                                                  |
| Root      | `npm run format:check`                                                                    | Fails on 20 unrelated new skill files; scoped project formatting passes |
| Root      | `npm run test:e2e` with E2E_BASE_URL=http://127.0.0.1:3001 and workspace Playwright cache | **11 passed**, Chromium development journey and all prior regressions   |
| API       | `.\.venv\Scripts\python.exe -m pytest -q`                                                 | **81 passed**                                                           |
| API       | `.\.venv\Scripts\ruff.exe check .` / `format --check .`                                   | Passed                                                                  |
| API       | `.\.venv\Scripts\python.exe -m app.export_contracts --check`                              | Passed, all six canonical exports                                       |

Acceptance evidence includes incremental availability before later generation, no projected-state commits on polling, delivery idempotence/order/stale rejection, semantic target safety and ID preservation, bilingual fixture output, isolated/revisable learner evidence, capacity/expiry/late-work guards, body/question bounds, mocked provider repair/failure behavior, and an actual browser journey through teaching/removal/remediation/correction. Provider transport tests use mocks, never secrets. No fresh dependency installation, microphone, speech, audio alignment, provider latency/cost, PDF retrieval, production browser exposure or deployment was verified.

Intermediate failures were corrected: Vitest needed relative feature imports; a newly added backend test lacked its Delivery import; the first root npm development-port command forwarded the argument incorrectly. No acceptance result is based on those failed attempts. Repository-wide Prettier reports 20 unrelated newly appeared skill files; these were not reformatted. Scoped application/docs/fixture formatting passed. Initial Get-NetTCPConnection inventory was denied; netstat and known task-owned process IDs were used instead. Build/dev may regenerate next-env.d.ts; the final build restores its production type references.

### Limitations and exact next task

Local configuration presence was checked without printing values: **GEMINI_API_KEY absent; GEMINI_MODEL absent**. Live request/response shape, account/model/schema compatibility, model-generated geometry, bilingual quality and pronunciation have no live evidence. M2 is not declared fully verified. Demo questions are keyword-selected topics and disclosed exact-answer branches, not arbitrary understanding. Reference vocabulary is English and intentionally narrow; missing semantics/ambiguous trees clarify. Only the binary-tree check has learner inference; broader assessment is not implemented. Pace/caption settings are preferences only until M3. Sessions are single-process and lost on restart; reload starts a new session. Text acknowledgement commits whole segments and does not implement M5 partial-playback reconciliation. The API is for the controlled local demo, not authenticated public deployment.

**Exact next task: configure an account-supported GEMINI_MODEL and server-only GEMINI_API_KEY, then run a bounded M2 live compatibility/quality check in English, Hindi and Hinglish, including application validation/repair and delivered-state behavior; record actual responses and sanitized failures without retaining student/private data.** Do not start M3 until this M2 evidence gap is resolved or explicitly accepted. No credential contents should enter version control/logs. Sarvam/ElevenLabs/audio/PDF/simulation work remains untouched.

Contract/decision details are in ARCHITECTURE's implemented M2 slice and D22. Historical evidence below describes earlier tasks, not current availability.

## Historical independent-session handoff — 2026-11-28

**Current milestone: completed M0/M1, layout extension and semantic readiness (the user's baseline through Prompt 1.2). M2 is next and has not started.** This handoff changes documentation only. The sections below retain implementation evidence; checks re-run for this handoff are distinguished here.

### Completed and partially completed tasks

Completed: initialization, health/proxy/environment setup, all 13 drawing commands, safe SVG/KaTeX/function plotting, pan/zoom, cosmetic animations, Zustand snapshots, lightweight diagram layout, shared Python/TypeScript reducers and optional semantic metadata. Details and earlier acceptance evidence follow below.

No scoped whiteboard/layout/semantic acceptance item is blocked. Broader requirements have foundations only:

| Requirement                    | Existing foundation                                                   | Remaining work                                                                    |
| ------------------------------ | --------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Semantic diagram references    | IDs, geometry/order, labels/roles, directed links and layout topology | M2 resolver, clarification, hierarchy/cycle checks and safe destructive targets   |
| Keyless teaching demonstration | Fixture health and provider-free playground                           | M2 teaching/adaptive branches, M3 sample audio, M4 scheduling and M5 interruption |
| Progressive teaching           | Cosmetic stroke/reveal animations                                     | Incremental planner and actual audio-clock synchronization/cancellation           |
| Session authority              | Reference reducer, snapshots and revisions                            | M2 REST in-memory session/turn foundation; M5 applied-prefix reconciliation       |
| Multilingual accessibility     | Latin/Devanagari fonts, keyboard viewport controls, reduced motion    | Bilingual generation, captions, pace/language preferences and voice commands      |
| Adaptive understanding         | Documented evidence/revision proposals                                | Learner-state runtime, evidence-linked updates and remediation tests              |

### Important files created or modified

Four semantic-readiness files are new and currently untracked: `apps/web/src/features/board/semantics.ts`, its `semantics.test.ts`, `apps/api/tests/test_semantics.py`, and `fixtures/board/semantics.json`. They contain schema/reference/pruning helpers, 15 frontend/13 backend cases and shared multilingual valid/invalid data. Include them with the related schema/reducer commit.

Modified source: frontend board `schema.ts`/`reducer.ts`; backend `app/schemas/board.py`/`app/board/reducer.py`. Modified exports: `contracts/drawing-command.v1.schema.json` and `board-document.v1.schema.json`. Version `1.0` is retained for additive optional metadata; strict older consumers must update schemas. No dependency or renderer/layout rewrite was needed.

Related documentation changes: AGENTS, PROJECT, ARCHITECTURE, ROADMAP, DECISIONS, PROGRESS, README and `docs/whiteboard.md`. This handoff additionally corrects obsolete Git status and README's stale claim that Qdrant configuration arrives at M6.

Navigation: board `store.ts` owns snapshots; `whiteboard.tsx`/`object-view.tsx` render; `layout.ts`, `layout-geometry.ts`, `layout-schema.ts`, `layout-examples.ts` and `layout-inspector.tsx` implement layout. See `docs/diagram-layout.md`. Backend `main.py`/`config.py`/`api/health.py`, frontend `next.config.ts` and root `playwright.config.ts` define runtime/test boundaries. `app/export_contracts.py` checks schemas; lockfiles are root `package-lock.json` and `apps/api/uv.lock`.

### Commands and results re-run during handoff

These commands completed successfully on 2026-11-28 with existing installed dependencies. Backend commands ran from `apps/api`.

| Directory | Exact command                                                | Result                              |
| --------- | ------------------------------------------------------------ | ----------------------------------- |
| Root      | `npm test`                                                   | **96 passed**, four files           |
| Root      | `npm run typecheck`                                          | Passed                              |
| Root      | `npm run lint`                                               | Passed, zero warnings               |
| API       | `.\.venv\Scripts\python.exe -m pytest`                       | **59 passed**                       |
| API       | `.\.venv\Scripts\ruff.exe check .`                           | Passed                              |
| API       | `.\.venv\Scripts\ruff.exe format --check .`                  | Passed, 14 files already formatted  |
| API       | `.\.venv\Scripts\python.exe -m app.export_contracts --check` | All exported schemas match Pydantic |

Build and 10 browser regressions passed during semantic readiness, **not re-run for this documentation-only handoff**. Production/visual results below are historical evidence. No fresh install, provider call, deployment or publication was performed. README contains equivalent locked uv commands. After editing, `npx prettier --write PROGRESS.md ROADMAP.md DECISIONS.md README.md`, `npm run format:check` and `git -c core.safecrlf=false diff --check` passed. An initial attempt to run an editing script via bare `python` failed because it is not on PATH; the backend virtual-environment executable was used instead. No files were changed by the failed attempt.

### Known limitations and unresolved decisions

No known failing regression or scoped blocker. Existing rendering/layout limitations are detailed below. Semantic relationships may contain cycles or contradictory hierarchy: schema validity does not prove a tree. Natural-language resolution, cascade deletion, learner runtime and a complete keyless teaching demo do not exist. Passing suites do not establish every possible cross-language edge case.

M2 must finalize executable session/turn/segment/learner-update contracts, including acknowledgement of text-only delivery before audio exists. Keep committed/projected state distinct and preserve M5's reconciliation boundary. Bound ambiguity/ownership checks and context projection. Choose Gemini model/schema subset/SDK using current official docs; live access and quality remain unverified.

M3 must select Sarvam model/mode, ElevenLabs model/voice, codec, duration tooling and mixed-script original/normalized alignment mapping, then verify playback/pace. M6 must test bilingual retrieval over English chunks before considering optional in-memory embeddings. PyMuPDF licensing suitability remains a setup/release review item. Audio provenance, terminology/pronunciation, latency/spend and hosting/access/HTTPS also need evidence. Architecture numeric limits are proposals, not measured guarantees. See D09, D13–D14 and D19–D21.

Qdrant, authentication, persistent databases and advanced drawing assessment are deliberately deferred, not missing prerequisites. Simulations are optional. This handoff introduces no new runtime architecture decision.

### Context not obvious from source

- The hackathon positioning is user-supplied; submission rules were not independently verified. Hindi/Hinglish explanations retain English examination terms. English fluency is not conceptual evidence.
- Adaptation/misconceptions are now core and session-local. Tutor output or silence cannot establish understanding; updates require student-message/check evidence.
- Batches validate after each operation and commit atomically. Create targets before adding semantic links via updates; later creation cannot rescue a forward reference.
- Semantic updates replace the complete value. Omission preserves, explicit null clears. Deletion can increment survivor revisions through pruning: simulate the sequence before assigning later expectedRevision values.
- Existing snapshots carry geometry/layout/meaning. Project bounded agent context at M2 without UI animation/viewport or unnecessary journal; do not infer subtree topology from proximity or invent legacy semantics.
- Python validates/preserves/prunes layout; placement/intersection calculations are TypeScript-only. Raw moves do not rerun layout or reconnect edges; use explicit helpers.
- FastAPI registers only `GET /api/v1/health` as an application API. Teaching/session/audio examples in ARCHITECTURE and reserved feature directories are plans. APP_MODE=live is a configuration value, not an integration claim.
- Root `.env` is ignored and shared by both apps. Only mode/origins/internal URL are configured; do not overwrite existing configuration. Restart apps after changes, rebuild production for changed rewrite destinations; CORS currently allows GET only.
- Playwright requires separately started apps. Prior ports 3001/8000/3002 are historical, not verified active processes here; README defaults to frontend 3000. Do not terminate unrelated listeners. Keep the workspace `.cache/playwright` path and unset E2E_PRODUCTION for development tests.
- Future session/learner/PDF memory assumes one API process and is lost on restart. Multiworker/serverless hosting requires a new storage decision.

### Git review and commit guidance

Git is now available with baseline **3277014 (`whiteboard done`)**. Earlier Git-unavailable reports below are superseded. Reviewed status including untracked files, diff statistics/source changes, whitespace, log, staged names, tracked environment filenames and ignore coverage. Pending changes comprise semantic source/tests/fixture/contracts plus scope/handoff docs; no later milestone functionality.

Nothing is staged (`git diff --cached --name-only` is empty). Only `.env.example` matches tracked `.env` patterns. `git check-ignore` confirms `.env`, `.data`, `.cache`, `apps/api/.venv` and node_modules are ignored. No credentials or unrelated files were staged; no commit or initialization was performed. LF-to-CRLF notices reflect local Git configuration, not whitespace failures. This review is not a full secret audit.

Suggested commit for the entire pending refinement: **`feat(board): add semantic metadata and document adaptive MVP handoff`**. Include the four untracked semantic files with schema/reducer/export changes and related docs; review explicit paths before staging.

### Exact next implementation task

**When explicitly requested, implement M2 — Incremental bilingual adaptive teaching engine.** Start with a bounded fixture-first REST text-question session/turn slice and shared versioned Pydantic/Zod contracts, reusing existing DrawingCommand/BoardDocument/reducers. Produce one validated short next segment, separate committed/projected context, label demo output and test reference ambiguity plus evidence-linked learner updates. Then finish M2's Gemini adapter, bounded spatial/ordinal/topological resolution and scripted misconception-remediation acceptance cases in ROADMAP.

Annotate relevant teaching objects; preserve English terms within Hindi/Hinglish teaching. Exclude STT/TTS, audio scheduling, M5 audio-prefix reconciliation, PDFs, optional simulations and assessment. This handoff itself does not authorize starting M2.

## Previous implementation state and evidence

Latest authorized task: **Bharat / Inclusive Education readiness audit complete**. The user identifies the completed baseline as through Prompt 1.2 (M0/M1 and layout in repository milestone names). Only minimal semantic metadata/serialization support was added; M2 and later teaching milestones remain unstarted.

### Audit findings and changes

- Already present: stable IDs/tombstones, geometry and creation order, object/board revisions, author/sourceTurnId, groups, contained labels, connector topology, strict commands, deterministic SVG/KaTeX/plots and full JSON snapshots.
- Missing: object-level semantic meaning. A circle's geometric kind is not a conceptual role, and a separate visible text object is not necessarily its semantic label.
- Implemented optional `semantic: {label,role,relationships?}` on existing create/object/update schemas in Zod/Pydantic. Nonblank labels support Hindi/English; roles are bounded slugs; directed links have an allowlisted type and active target ID. No new command family, store, renderer, layout algorithm or serialization service was needed.
- Geometry/style moves and snapshots preserve semantic fields. Metadata-only update increments ordinary revisions; omission preserves meaning and explicit null clears it. Unknown/self/duplicate links are rejected atomically.
- Erase/clear prune stale active links and increment affected survivor object revisions once per command, preserving geometry/identity/source. No subtree resolver or cascade-delete action was implemented.
- Legacy fixtures and metadata-free snapshots still pass the original regressions. The shared `fixtures/board/semantics.json` verifies labels, roles, topology, equation ordering and invalid input across languages.

### Semantic-readiness verification (previous implementation task)

| Command/check                                | Result                                                      |
| -------------------------------------------- | ----------------------------------------------------------- |
| `npm test`                                   | **96 passed**: existing 81 plus 15 semantic readiness cases |
| API `python -m pytest`                       | **59 passed**: existing 46 plus 13 semantic readiness cases |
| `npm run test:e2e`, development port 3001    | **10 passed**: existing engine/layout/browser regressions   |
| `npm run typecheck`, `npm run build`         | Passed                                                      |
| `npm run lint`, `npm run format:check`       | Passed                                                      |
| API `ruff check .`, `ruff format --check .`  | Passed                                                      |
| API `python -m app.export_contracts --check` | Passed: canonical drawing/object metadata exports updated   |

Backend commands ran from `apps/api` using its existing virtual environment; README's equivalent locked uv commands remain valid. No provider calls, package additions or deployment were performed. Git was reported unavailable during that earlier task; the successful Git review in the handoff above supersedes that report. No Git initialization was performed during this handoff.

### Refined scope and unimplemented behavior

PROJECT/ARCHITECTURE/ROADMAP/DECISIONS now prioritize native-language conceptual access to English-medium resources, incremental teaching, English academic terminology, evidence-based adaptation and accessibility. Adaptive understanding/weak-concept/misconception tracking is core planned M2–M5 work; it is **not implemented by this task**. PDF grounding is planned in session memory, with Qdrant/authentication/persistent user databases deferred. Simulations are optional after core reliability, and advanced drawing assessment is deferred.

Semantic/voice reference resolution (“left node”, “second equation”, “right subtree”), bilingual generation, learner-state updates, captions/pace controls, spoken commands and turn-safe interruptions remain future milestones. The current fixture health/playground is provider-free; a finished, clearly labeled keyless teaching/audio/adaptive demonstration is still planned at M2–M5. Semantic labels are descriptive, not proof of a valid hierarchy; future destructive traversal must validate topology/ambiguity/ownership and account for deletion-driven revisions.

No unresolved readiness blocker remains. Remaining assumptions are in DECISIONS: provider/model/voice access, mixed-script alignment, pace behavior, cross-language PDF retrieval and hosting/spending. Exact next milestone is **M2 — incremental bilingual adaptive teaching engine**, only when explicitly requested.

## Previous task — diagram layout evidence

Previous completed task: **lightweight diagram layout extension complete**. Existing drawing commands are preserved; M2 and later milestones remain unstarted. The development playground now has five additional Layout examples (flowchart, binary tree, array, geometric figure and neural network), live diagnostics and a bounds overlay.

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

All M1 acceptance criteria have evidence above. No unresolved M1 blocker remains. Git was reported unavailable during the original task; it is available at this handoff. No commits were made by this task.

## Milestone status

| Milestone                 | Status            | Next dependency                                                                                 |
| ------------------------- | ----------------- | ----------------------------------------------------------------------------------------------- |
| M0 Initialization         | Complete          | M0 regression checks remain passing                                                             |
| M1 Whiteboard             | Complete          | Engine/command documentation in docs/whiteboard.md                                              |
| M2 Teaching engine        | Not started       | Explicit request; incremental bilingual planning, semantic references and core learner evidence |
| M3 Voice                  | Not started       | Sarvam/ElevenLabs models, codec and alignment evidence                                          |
| M4 Synchronization        | Not started       | Audio-driven scheduling and animation adaptation                                                |
| M5 Interruptions/sessions | Not started       | Authoritative session state and applied-prefix reconciliation                                   |
| M6 PDF grounding          | Not started       | PyMuPDF and session-scoped in-memory retrieval; no Qdrant prerequisite                          |
| M7 Simulations            | Optional/deferred | Only after core teaching reliability and an explicit request                                    |
| M8 Student assessment     | Deferred          | Advanced drawing/handwriting assessment is outside MVP                                          |
| M9 Polish/deployment      | Not started       | Release scope and hosting/access decisions                                                      |

## Current limits and unresolved future decisions

- Board state is local and manually serializable; no persistence/session endpoints or server reconciliation exist yet.
- Snapshots validate schema/invariants, not authenticity; M5 supplies authority and cancellation.
- Stroke/reveal animations are cosmetic. M4 must make progress follow audio time and M5 must stop pending work.
- Function grammar/sample count are bounded; steep/discontinuous graphs are approximate and large exponents/invalid math produce gaps.
- Text layout uses approximate wrapping and explicit clipping boxes. LaTeX is a small safe subset with visible fallback for unsupported syntax; general TeX/layout is not promised.
- Browser evidence is Chromium; other-browser foreignObject/font/animation behavior remains untested.
- No student drawing tools, selection handles, simulations, live providers, speech alignment, PDF ingestion or deployment are implemented.

Provider/model/voice access, mixed-script alignment, audio duration/pace behavior, bilingual PDF retrieval, spending and hosting remain unresolved. Qdrant/authentication/persistent user databases and advanced assessment are deferred. D19–D21 record the refined core adaptive scope and semantic readiness; no learner runtime was implemented.

## Historical exact next task

**When explicitly requested to implement M2 — Incremental bilingual adaptive teaching engine: build the fixture/Gemini next-segment planner and minimal REST in-memory session/turn foundation, reusing existing DrawingCommand/BoardDocument schemas. Require semantic labels/roles for relevant teaching objects; validate spatial/ordinal/topological references, projected sequences and evidence-linked understanding/weak-concept/misconception updates. Preserve English academic terms within Hindi/Hinglish explanations and visibly label keyless fixture branches.** Do not implement STT/TTS, audio synchronization, M5 reconciliation, PDF retrieval or optional simulations/assessment in that milestone.

## Local review

Previous sessions used development port **3001**, API port **8000**, and production smoke port **3002**. These are historical addresses, not verified active processes at handoff. Review the playground at `http://127.0.0.1:3001/dev/whiteboard`; production `http://127.0.0.1:3002/dev/whiteboard` is intentionally 404. Processes may need restarting in a later session; use README commands rather than assuming these ports remain active.

## Future updates

Record requested milestone, behavior delivered, commands/outcomes, manual evidence, limitations, decisions changed and one next task. Distinguish implemented, tested and demonstrated work.
