# Incremental lesson playback and measured responsiveness

The pipeline uses REST and bounded polling. A question returns a canonical session/turn bundle; the browser can begin TTS as soon as the first validated short segment is ready. Automatic speech is enabled for new lessons and can be disabled. Browser autoplay rejection retains a direct Resume control; text teaching stays available.

The model is instructed to produce one coherent conceptual/drawing advance in 1–3 conversational sentences, normally targeting 4–12 seconds of speech. Existing 600-code-point and operation/segment/turn bounds remain. Output is never split after generation: that would invalidate phrase cues, identity, layout and continuation. Actual speech duration comes from media, not that prose target.

## One step ahead

Provider-completion failures are distinct from browser audio validation. OpenRouter responses must have one choice, finish_reason=stop and nonempty non-refused teaching text before plan validation. Errors distinguish output-limit completion (length), filtering, tool calls, provider error, unknown reason and malformed envelopes, with valid numeric completion-token count when supplied. No partial JSON is used or automatically retried. A failure does not mean the student's question was too long; capture the reported reason before changing budgets or providers. These safe diagnostics contain no raw model text or credentials.

Actual `playing` starts one next-segment preparation request. The server allows only the successor of the current ready segment and deduplicates repeated requests. The browser synthesizes that successor while current speech plays. Its queue holds at most one current item and one future item. Future TTS errors are retained until transition, so useful current speech can finish. No whole lesson is generated or synthesized upfront, and pause/resume does not resubmit played items.

The speculative plan uses a private projected board/catalog with explicit `summary.prospectivePlayback` and `prospectiveConceptIds`. The model can plan against the state expected after the current segment, and only that conditional context can use the pending prerequisite. Completed segments, introduced/delivered concepts, student evidence, messages, canonical board and committed visual bindings remain acknowledged-only. There is no second conversation history. When current speech ends, ordered delivery commits exactly that step. Only then may the prepared next audio/drawing timeline start, after its expected board is compared with the canonical snapshot. M4 media-clock ordering and snapshot seeking remain intact; M5 now reconciles registered interruption prefixes; see [sessions](sessions.md).

Server admission is still two generation jobs per process. A canceled synchronous provider call may finish within its existing timeout; its result cannot publish, and its capacity slot stays occupied until the worker actually exits. An existing-turn continuation can wait for capacity without rejecting the completed current step. No automatic provider retries, fallback models, paid service changes, streaming or WebSockets were added.

Stop, error, expiry, unmount and session/turn/epoch replacement abort local prefetch/TTS, clear the future queue, and send a bounded best-effort cancellation for an accepted speculative server job. Already-ready validated manifests can remain until session expiry; they do not generate a third segment without playback. Explicit restart can resume a canceled missing continuation, including cancellation after the source step was acknowledged. Stale mutation bundles and delayed failed-turn reconciliation cannot overwrite a newer session.

## Network contracts

Legacy text routes remain compatible. Additive routes under `/api/v1`:

| Route                                              | Response / behavior                                                              |
| -------------------------------------------------- | -------------------------------------------------------------------------------- |
| `POST /sessions/{sid}/lesson-turns`                | `{session, turn}` after question acceptance, removing the sequential session GET |
| `POST /sessions/{sid}/lesson-delivery`             | `{session, turn}` after ordered delivery, removing the sequential turn GET       |
| `POST /sessions/{sid}/turns/{tid}/prefetch`        | `{epoch, segmentIndex}` requests at most one next plan; returns TurnView         |
| `POST /sessions/{sid}/turns/{tid}/prefetch/cancel` | Same bounded body; cancels only the owned unpublished preparation                |

`TurnView.preparingIndex` identifies real in-flight/waiting generation. Poll at 150 ms only while preparing or waiting for the first segment, rather than polling continuously throughout playback. Each poll awaits the prior request, avoiding concurrent polling. All requests retain deadlines and actionable errors. Duplicate mutations retain their original request IDs. A lesson bundle validates matching epoch, active-turn identity and mode. New schemas `lesson-update.v1` and `prefetch.v1`, additive turn fields, and shared `fixtures/pipeline.json` are checked in Python and TypeScript. Teaching/drawing protocol remains 1.0.

## Instrumentation

The optional “Playback timing measurements” details panel summarizes rolling numeric samples (maximum 256 per session), P50/P95, failures and cancellation. It stores no lesson text, audio, credentials or personal transcript. New-session reset discards old in-flight metric completions.

| Measurement           | Boundary                                                                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| STT                   | Browser recognition upload through validated transcript; server `Server-Timing: stt` measures request processing including upload/validation/provider |
| LLM                   | Monotonic backend planner call, including bounded repair and validation; null for fixture-only generation                                             |
| Validated generation  | Admission through publication, including async dispatch/provider/compilation; capacity waiting excluded                                               |
| TTS                   | Browser synthesis request through validated speech/alignment; server `Server-Timing: tts` includes request processing/provider/timeline validation    |
| First audio           | Accepted Ask action through first actual `playing` event; includes manual delay if auto-speech is disabled                                            |
| Step gap              | Actual current `ended` through successor `playing`, including acknowledgement and media startup                                                       |
| Synchronization error | Absolute scheduled-event vs observed audio-time dispatch error; seek reconstruction excluded                                                          |

Wall-time metrics use `performance.now()` / `perf_counter()`. They never drive drawing progress. Pause and buffering continue to obey actual audio time. Dispatch measurements do not establish hardware/output delay, visible paint time, pronunciation or phrase correctness.

Known instrumentation limit: successful TTS/LLM request samples are not playback acceptance. The user subsequently reported good operation but also showed a generic decoded-duration/alignment rejection with zero request failures. `speech.ts` does not yet expose the individual metadata guard or a separate playback-validation failure counter. The failing branch, duration and alignment extents are unknown. This remains the next focused investigation in PROGRESS; no playback fix is claimed by these performance results.

## Before/after benchmark

[Measured raw runs and summaries](pipeline-benchmark-results.json) contain three authored lessons (binary tree, stepwise Pythagoras, Hinglish binary search), repeated three times in each condition: nine first-audio samples and fifteen step gaps. Both conditions use the production API/session coordinator, TTS service validation/timeline compiler, browser player and SVG renderer. Only provider behavior and transport delay are controlled: 250 ms generation delay, 400 ms mocked TTS, 30 ms API delay, and identical authored silent MPEG clips. These are requested fixture delays; reported results are actual elapsed observations, not sums of those constants. The audio contains no speech. No live provider was contacted.

The baseline was captured from the existing M4 workspace before optimization. The optimized runs use the same input text/languages, fixture content, clip lengths, repetition count, browser and local dev-server conditions. Baseline manual Play is clicked immediately when enabled to exclude human reaction time; optimized Ask can autoplay. API counts include setup/health. There are exactly 24 generation calls, 24 TTS calls and 24 played clips per condition, with at most one TTS request concurrently. This proves the measured improvement did not come from extra speculative calls. Nine samples make P95 sensitive to local scheduling/cold compilation; results are local controlled evidence, not production latency guarantees. STT is instrumented/tested but not benchmarked by these text-input lessons.

Reproduce from root with the local benchmark API on 8013 and Next.js on 3013 (explicit `API_INTERNAL_BASE_URL=http://127.0.0.1:8013`). From `apps/api`, start `.venv/Scripts/python.exe -m uvicorn tests.pipeline_benchmark_app:app --host 127.0.0.1 --port 8013`; it explicitly ignores root provider settings and cannot call a live TTS provider. Then from root:

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.cache/playwright'
$env:E2E_BASE_URL = 'http://127.0.0.1:3013'
$env:PIPELINE_BENCHMARK = 'after'
npx playwright test tests/e2e/pipeline-benchmark.spec.ts
apps/api/.venv/Scripts/python.exe tools/summarize_pipeline_benchmark.py
```

The benchmark is opt-in and skipped in ordinary regression runs. `PIPELINE_BENCHMARK` selects an artifact name, not a production behavior toggle; recreating “before” requires the pre-optimization source. Raw runs live under ignored `.cache/pipeline-benchmark`; the summarizer publishes only authored numeric benchmark data. Current results, regressions and remaining live acceptance are recorded in PROGRESS. Measured overlap and removal of round trips give a substantial inter-step improvement without evidence requiring streaming infrastructure.

References consulted: [MDN media preload](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/preload), [MDN media loading](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/load), [FastAPI response timing middleware](https://fastapi.tiangolo.com/tutorial/middleware/), and installed Next.js 16.4.6 client-component documentation.
