# M4 audio and whiteboard synchronization

The subsequent responsiveness optimization adds bounded one-ahead LLM/TTS preparation and optional automatic first playback while preserving this media-clock execution contract. See [pipeline performance](pipeline-performance.md), D37 and current PROGRESS; whole-step commitment and M5 reconciliation boundaries are unchanged.

The backend compiles teaching cues against original ElevenLabs character alignment. The browser schedules commands and renders stroke progress from `HTMLAudioElement.currentTime`. No text-length estimates, elapsed wall time, drawing timers, provider fallback or new dependencies are used.

## Contracts and deterministic failures

`POST /api/voice/synthesize` retains narration-only M3 compatibility. Synchronized requests additionally supply a paired `segment: SegmentPlan` and `board: BoardDocument`. Narration must exactly equal the segment narration. The browser strips TextSegment's transport identity fields before submission. The endpoint validates the complete operation replay, stable create IDs and action uniqueness before requesting paid audio; its bounded request limit is now 1,200,000 bytes to accommodate the snapshot. It never mutates session state.

Synchronized responses add `timeline` using [timeline.v1](../contracts/timeline.v1.schema.json). Existing teaching protocol version `1.0` and drawing-command grammar are preserved. Every event includes `actionId` (commandId), `objectId` (null only for clear_board), `operationIndex`, `startTimeSeconds`, `durationSeconds` and the validated `command`. Indices preserve complete operation order; timestamps cannot decrease. Simultaneous commands retain operation order, including create-before-highlight dependencies. A browser also validates identities, bounds, command equivalence to the segment, and a full reducer replay before playback.

Phrase matching uses Unicode NFKD plus case folding, replaces punctuation/whitespace runs with a space, and retains combining marks. Occurrences are one-based, nonoverlapping matches, including repeated Hindi/Hinglish/English phrases. Original source spans remain Unicode code-point offsets, not UTF-16 indices. Provider entries can contain several code points: every code point maps to that entry's actual start/end. A cue's start edge uses its first matched character's start; its end edge uses its last matched character's end. No language-specific word segmentation is assumed. Browser casefold exceptions are generated from Python 3.12's Unicode 15.0 table; [shared cases](../fixtures/narration.json) check cross-language normalization.

The concatenated original alignment must be canonically NFD-equivalent to the exact narration. Canonical composition differences and grouped character entries are supported. Missing alignment, changed content, missing phrases, backwards cue times, invalid references or missing stable IDs fail explicitly. Original-to-spoken number expansion (e.g. `12` versus `twelve`) requires an explicit future span map and is rejected; `normalized_alignment` is never silently substituted. Invalid operations return 422 before synthesis; unresolved alignment returns 502/`timeline_unresolved`. Text-only delivery remains available. No automatic re-synthesis spends additional credits.

Default create animation duration is 700 ms; explicit 0–4000 ms is honored and clamped to remaining aligned speech. Mutations are instantaneous. `timeline.durationSeconds` means the last aligned character end, **not decoded audio duration**. The browser separately checks every original alignment end and timeline extent against decoded duration, allowing trailing silence and at most 5 ms of endpoint excess for millisecond quantization and MP3 frame/padding differences (D39). The same bound applies at actual ended: accepted trailing events/strokes settle to the timeline endpoint, while larger premature completion fails. Ordinary dispatch/pause/seek/interruption retain the actual audio clock. Bounds are validated before any drawing dispatch. Backend audio decoding remains deferred; MP3/container validation and actual browser decoding retain their M3 roles.

The optional cache stores base speech only. Each request recompiles the timeline against its own segment/snapshot, so identical narration cannot reuse another plan's events. Audio and session data remain in memory.

## Independently testable ownership

| Module                                                         | Responsibility                                                                                                     |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| API `app/narration.py`, `services/timeline.py`                 | Unicode span resolution, alignment identity, timeline compilation                                                  |
| API `schemas/timeline.py`; browser `features/sync/timeline.ts` | Complete timeline validation and reducer preflight                                                                 |
| Browser `features/sync/scheduler.ts`                           | Media-event lifecycle, one animation-frame loop, ordered dispatch cursor and timing measurements                   |
| Browser `features/sync/executor.ts`                            | Snapshot restore, deterministic reducer execution, per-object progress                                             |
| Browser `features/board/object-view.tsx`                       | SVG dash offset/fill progress and text/equation reveal, with no independent CSS animation for synchronized objects |
| Browser `features/voice/speech.ts`, `lesson-audio.ts`          | Sequential loading/playback, scope guards, resources and existing server delivery                                  |

`playing` starts sampling; pause and `waiting` stop the frame loop after sampling the final actual position. Network `stalled` alone does not stop sampling because buffered audio can still advance. Timeupdate is a supplementary sample, not a separate clock. Duplicate playing events cannot create another loop. Rate changes need no time conversion: progress continues to use media seconds. A late/background frame catches up from actual audio position; foreground timing is tested, background dispatch latency is not guaranteed.

Each due command executes once per traversal. Stroke progress is `(currentTime - eventStart) / duration`, clamped to 0–1. On `seeked`, the executor restores the segment's starting snapshot, replays all commands due at the requested time, and recomputes intermediate strokes. Both forward and backward seeks rebuild identical documents, revisions and tombstones. Reconstruction does not count as measured live dispatch. Seeking is supported within the current uncommitted audio segment; replaying earlier committed lesson segments is outside M4.

`ended` samples the final clock and verifies the timeline finished before calling existing whole-segment delivery. The server commits the canonical board/history/evidence only after that delivery. M5 additionally supports registered-prefix interruption transactions; see [sessions](sessions.md). Stop/error cancels loading, queue, frames, listeners and stale callbacks, freezes the classroom's applied preview, and leaves the pending whole segment uncommitted. Restart rebuilds from its canonical starting snapshot; manual text delivery replaces the preview with the complete canonical step. New sessions restore their canonical boards. The preceding local stop/replay description is the M4-only boundary: M5 classroom microphone/Stop now reconciles the registered prefix before a focused question or fresh-turn resume; partial checks/learner updates are withheld. The standalone demo explicitly resets its own board on stop/replay.

Unmount/pagehide/session replacement/expiry cancel owned resources. URLs are revoked, media source removed, audio paused, handlers/listeners detached, pending requests aborted and late completions guarded by player epoch plus current audio/item identity. Delivery already sent cannot be undone by stopping playback. Human device/audio review remains necessary.

## Circle demonstration and measurement

Open `/sync-demo` from the homepage. **Live circle explanation** sends developer-authored circumference/center/radius narration and three phrase cues through the production synthesis/timeline/player/renderer path. It requires the configured eligible ElevenLabs voice/key and exposes provider failures. No live provider request was made for M4 verification; existing payment/voice-access and multilingual pronunciation blockers remain open.

**Silent synthetic timing fixture** is keyless, explicitly silent, and uses authored MPEG frames plus prescribed character/event timestamps in memory. It exercises the same player, scheduler, executor and SVG renderer with three progressive circle objects and seventeen simultaneous highlights. It never claims the silent track contains speech or estimates live narration timing. Python/shared fixtures separately demonstrate phrase-to-timestamp compilation for the circle and Unicode cases.

Measurements record `observedAudioTime - scheduledAudioTime` at event dispatch, in milliseconds. P95 and maximum absolute errors are displayed after playback. This measures scheduler dispatch lateness, not audio hardware latency, visible paint time, provider alignment truth or semantic phrase accuracy. Seeks are excluded from measurements; pause/resume and repeated traversal semantics are covered separately.

Run from root:

```powershell
npm run test
npm run typecheck
npm run lint
# With Next.js running; the synthetic demo needs no API/provider:
npx playwright test tests/e2e/sync.spec.ts
```

Run from `apps/api`:

```powershell
.venv/Scripts/python.exe -m pytest -q tests/test_timeline.py tests/test_tts.py
.venv/Scripts/python.exe -m app.export_contracts --check
```

The focused mocked clock tests cover playback, pause/resume, buffering, equal-time events, missing timelines, invalid alignment, deterministic seeking, cancellation, replay, stale listeners/frames and final completion. Real Chromium additionally checks SVG pause behavior, seeking, replay and navigation teardown. Current command results and the measured 20-event foreground gate are recorded in [PROGRESS](../PROGRESS.md).

Sources consulted 2026-11-30: [ElevenLabs original/normalized timestamp response](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps), [HTML media event and seeking specification](https://html.spec.whatwg.org/multipage/media.html), [MDN currentTime](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/currentTime), [MDN timeupdate frequency](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/timeupdate_event), and installed Next.js 16.4.6 `node_modules/next/dist/docs/01-app/03-api-reference/01-directives/use-client.md`.
