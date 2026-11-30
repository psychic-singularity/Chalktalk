# M5 sessions and push-to-talk interruptions

Automatic continuation update: completing and acknowledging the final spoken clarification invokes the existing Resume lesson action once, unless capture, pause/stop, changed session/turn, failure/retry, unmount or a checkpoint blocks it. Old audio is released before continuation; resumed speech follows the existing automatic-speech preference. Text-only delivery still waits for an explicit action. Pending resume requests participate in existing interruption cancellation, so a new question wins over a late response. This supersedes the explicit-only resume wording below; prerequisite validation and board-prefix reconciliation are unchanged.

Contextual doubt correction (D41): retaining a BFS/DFS graph does not request the next traversal frame. Focused doubts use the current board/history, can finish directly or use distinct answer segments, and then wait for another question or explicit Resume lesson. The compiler rejects automatic graph advancement in a doubt, and text-only doubt batches do not receive an old visual-purpose prefix. Recorder/capture callbacks are accepted once per capture; later questions remain independent. Exact repeated segments and unclosed sentences use bounded repair, while abnormal provider finishes are rejected before publication. New temporary teaching_trace diagnostics are gated by existing TEACHING_DIAGNOSTICS on the backend/development mode in the browser; they include IDs and safe finish/token metadata only. Existing separate rejected-plan evidence is unchanged. See current PROGRESS for exact tests and live limitations.

The classroom supports interruption during generation, synthesis, speech and progressive drawing. This uses the existing temporary FastAPI session, REST endpoints, bounded preparation and SVG reducers. There is no always-listening microphone, WebSocket, database, provider switch or new dependency.

## State and ownership

| State       | Meaning                                                                                               |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| IDLE        | Session ready for a question                                                                          |
| LISTENING   | Browser requesting/capturing push-to-talk input                                                       |
| THINKING    | Question accepted or preparing/transcribing a response                                                |
| TEACHING    | Current tutor audio is playing                                                                        |
| INTERRUPTED | Local playback stopped; reconciliation/replacement or explicit resume is pending                      |
| ERROR       | Capture, request, playback or reconciliation failed; actionable retry/text recovery remains available |
| COMPLETED   | The current teaching turn finished delivery                                                           |

`features/session/machine.ts` defines local state transitions. SessionView exposes server `state`, `currentTurnId`, `resumeAvailable` and an interruption position. Browser `phase` overlays actual device/playback activity on that server snapshot: server LISTENING is a last accepted request state, not proof that a microphone remains open. Cancelled capture returns locally to INTERRUPTED/IDLE, and a late listening acknowledgement cannot erase a capture error.

Session ID, preferences, lesson/topic, canonical board, messages, concept evidence and turn manifests remain server-owned. Turn/segment indices and acknowledgement identify the current lesson step. The browser's `playback()` reads actual media time and completed/pending action IDs from the active player plus committed board events; it does not create another history or drawing clock. The session remains memory-only with existing expiry/capacity limits. Reload still starts a fresh session; persistent refresh recovery, authentication and durable history are not added by this request.

## Microphone interruption transaction

1. A press during active teaching or a pending question synchronously pauses the media, samples its actual clock, settles due drawing operations and disposes the scheduler/listeners. Requests and future audio are aborted/discarded before waiting for a server round trip.
2. Capture begins immediately, while an idempotent interruption request reconciles the local cursor. Permission/STT failures have editable text and explicit recovery. Recording remains bounded to the existing 25 seconds.
3. The server verifies the cursor against its registered alignment/timeline and exact ready segment, commits only the applied prefix, preserves object IDs/tombstones and safe visual bindings, cancels generation/synthesis, advances the epoch and releases the active turn.
4. Only original aligned character entries whose end is at/before the cursor enter an interrupted tutor message (`interrupted: true`). Unheard narration, future operations, the partial segment's check and learner update do not commit. A whole step already accepted in an acknowledgement race remains canonical and is not applied again.
5. After transcription **and** successful reconciliation, an interruption transcript submits as a new explicit question with a fresh turn ID. The agent receives original lesson context, preserved board/catalog, interrupted position and real conversation/evidence. Ordinary idle STT retains the previous editable/manual Ask flow.
6. “Resume lesson” creates another fresh turn against the current board and the saved original lesson. A focused answer can also be interrupted; nested doubts retain the original resume context. Live planning may continue or replan around the preserved scene. The fixture demonstrates reuse of its existing curve rather than redrawing it.

If reconciliation fails, keep the frozen preview and block new teaching until the same request/body is retried successfully. Concurrent retry attempts share one promise/idempotency key. Rapid repeated microphone events do not create duplicate interruptions; recapture cancels the old transcription and guards the awaited reconciliation/transcript callback with a capture epoch. The microphone component is keyed by session/language, not turn epoch or busy state, so an interruption acknowledgement does not unmount a live recording.

## Predictable drawing prefix

Operations are atomic; stroke animation is presentation. At interruption, every operation whose start event is due at actual audio time finishes visibly to progress 1. Later operations are discarded. This can finish a partly drawn stroke immediately; it never stores partial SVG geometry or invents a fractional reducer command. Equal-timestamp operations retain their existing order and all belong to the due prefix.

The server verifies `appliedOperationCount == count(events with startTimeSeconds <= audioPositionSeconds)` and the current segment index/token before mutation. It replays that exact command prefix through the existing reducer and prunes layout/bindings to valid preserved IDs. No raw browser SVG, arbitrary board snapshot or model-supplied code is accepted as applied state. Seeking before interruption still reconstructs the active segment first, so the submitted cursor reflects its actual current playback position.

The audio clock and a client-reported position cannot prove physical audibility or student comprehension. The token binds the claimed position/prefix to validated synthesis; it is not an authentication credential. Hardware latency, spoken alignment quality and trusted-user authentication remain separate concerns.

## Scoped speech and API contracts

Classroom synthesis now includes optional `playbackScope: {sessionId, turnId, epoch, segmentIndex}` alongside the existing segment/snapshot. Before synthesis the backend checks those inputs against the authoritative ready plan and expected starting board. On successful, still-current completion it registers alignment/timeline metadata and returns an opaque `playbackId`. It stores no generated audio in this registry. Standalone narration and the circle demo remain compatible without scope.

| Route under `/api/v1`            | Contract                                                                                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `POST /sessions/{sid}/interrupt` | `interrupt.v1`: requestId, baseRevision, nullable turnId, epoch, optional cursor, optional pendingRequestId, listening flag; returns SessionView |
| `POST /sessions/{sid}/resume`    | `resume.v1`: requestId, baseRevision, epoch; returns the canonical `{session, turn}` bundle with a new turn ID                                   |

The cursor is `{segmentIndex, playbackId, audioPositionSeconds, appliedOperationCount}`. `pendingRequestId` handles an aborted question POST whose turn ID has not reached the browser: the server resolves only that exact accepted question, or tombstones it so a late request cannot start teaching. If the question never reached the server, there was no accepted lesson to resume; no history/lesson coverage is fabricated for it. Existing accepted lessons and their current topic are preserved even if interruption beats the first ready segment.

An in-flight delivery race accepts an old base revision only when the retained delivery record proves that exact source step was already committed in the same turn/epoch. Duplicate interruption requests replay the same response; reused IDs with different content or a resume ID owned by another operation fail safely. Old question/delivery/poll responses cannot overwrite the replacement turn, even if a mocked network ignores abort.

TurnView adds `interrupted` status; Message adds an optional interrupted flag. Session/speech/teaching context fields are additive, teaching/drawing protocol remains 1.0, and legacy delivery endpoints remain supported. Pydantic/Zod share `fixtures/interruptions.json`; generated `interrupt.v1` and `resume.v1` schemas are exported with the existing contracts.

Generation jobs, prefetch work and owned asynchronous TTS are cancelled on interruption. A synchronous LLM transport already executing cannot be forcibly stopped: discard its result and retain its occupied generation slot until the worker exits within its existing bounds. Previously accepted STT may similarly finish at the provider after browser cancellation; capture epochs prevent it from submitting an old question. No automatic paid retries or provider/voice fallback are added.

## Demonstration and verification

In fixture mode, ask “Explain TCP congestion control”, play the lesson, and hold the microphone while the curve is drawing. Ask **“Why does the congestion window double every RTT?”** The fixture explains the idealized slow-start ACK mechanism: W segments produce about W acknowledgements over one RTT; one MSS per ACK yields roughly 2W, with delayed ACKs, limits and congestion changing that simplified behavior. It distinguishes congestion avoidance. Release the microphone, hear/read the focused answer, then choose **Resume lesson**. Existing curve IDs survive. Fixture teaching stays labeled; live Sarvam/ElevenLabs require eligible credentials and are not silently replaced by fake services.

The opt-in browser harness uses `tests.interruptions_app` on 8014, Next on 3014 (`API_INTERNAL_BASE_URL=http://127.0.0.1:8014`), authored silent MPEG, synthetic character timestamps and fake MediaRecorder input. It exercises real production scoped synthesis/registration/reconciliation endpoints; it cannot reach a live provider. From root, with those isolated servers running:

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.cache/playwright'
$env:E2E_BASE_URL = 'http://127.0.0.1:3014'
$env:M5_E2E = '1'
npx playwright test --workers=1
```

One worker prevents test-only delay controls from interfering across tests. The controlled benchmark remains separately opt-in. API tests cover registered prefixes, ID/binding preservation, heard-only history, omitted checks/evidence, stale epochs, pending request tombstones, active TTS cancellation, retained LLM admission, final acknowledgement races, nested doubts and original-lesson resume. Mocked frontend tests cover synchronous stop, stale mutation responses, coalesced retries, cancelled capture state, deterministic animation settlement and schema parity.

Chromium measurements record microphone-handler → `audio.pause()` invocation latency, not audible device latency. Current results and exact commands are in PROGRESS. Live speech/pronunciation/physical-device review, the previously reported generic metadata-duration rejection, and historical M2 narration correctness are not resolved by synthetic interruption proof. No M6/PDF, continuous VAD, persistent sessions or deployment is introduced.

References consulted: [MDN media currentTime](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/currentTime), [MDN pause behavior](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/pause), [FastAPI async testing](https://fastapi.tiangolo.com/advanced/async-tests/), and installed Next.js 16.4.6 client-component guidance.
