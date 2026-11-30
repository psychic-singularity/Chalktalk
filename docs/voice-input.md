# M3 speech input

Implemented scope: browser push-to-talk recording, Sarvam transcription, editable transcript review, and submission through the existing teaching question/check-answer flow. Timestamped tutor synthesis and sequential playback are implemented separately in [voice output](voice-output.md). Precise drawing synchronization, voice command execution and interruption reconciliation remain future work. M2 narration correctness remains open independently.

## Setup and use

Set `SARVAM_API_KEY` in the ignored root `.env`, exclusively on the backend. `SARVAM_MODEL` defaults to `saaras:v4`; the explicit legacy `saaras:v3` option uses the same documented modes. Restart FastAPI after changing settings. No Sarvam SDK was installed in this repository. The adapter uses the existing locked `httpx2==2.16.2` REST client, now declared as a runtime dependency. No dependency version was changed.

Start both applications using README commands. Start a classroom session, save the desired language, then hold **Hold to talk** with a pointer, or focus it and hold Space/Enter. Release to transcribe. On the first permission prompt, allow the microphone, then hold again if the original gesture ended. Assistive technology activation without a pointer/key gesture toggles start/stop. Cancel discards capture or a pending transcription; switching tabs, losing window focus, changing language, starting a fresh session or starting a teaching turn also discards stale voice work.

The UI shows microphone permission, recording, processing and error states. A successful transcript appears below the control and replaces the editable **Question or check answer** field. Review/correct it, then press **Ask**. The existing store supplies request IDs, session revisions and pending-check routing; STT does not create a separate conversation or auto-submit a turn. Typed questions work without a microphone or Sarvam credentials.

Speech recognition is explicitly live, including when teaching is in fixture mode. No recording is fabricated or silently transcribed by a demo provider. Without credentials, the endpoint returns an actionable unavailable error and text teaching still works.

## Executable HTTP contract

`POST /api/voice/transcribe?language=en|hi|hinglish`

The body is raw binary audio with its `Content-Type`, not a multipart browser upload. This avoids multipart parsing/spooled temporary files on the application server. Next.js proxies the same-origin route to FastAPI, independently of existing `/api/v1` teaching routes. Use HTTPS outside localhost; microphone capture requires a secure browser context. Credentials are attached only to FastAPI's fixed HTTPS Sarvam request and never sent to the browser. Requests with an unapproved Origin are rejected in addition to the existing CORS configuration. This remains the repository's local, unauthenticated demo architecture.

Limits: 2 MiB body, 25-second browser capture, 10-second upload deadline, 30-second browser request deadline, 20-second provider transport timeout and 22-second outer provider deadline. Two concurrent provider requests per API process; excess returns 429 with Retry-After. FastAPI's per-route body limit also covers requests without Content-Length. Existing teaching routes retain their 256 KiB limit. The backend checks audio MIME types plus container signatures for WebM, Ogg, MP4/M4A and WAV. It does not decode or probe duration; Sarvam validates codec integrity and its 30-second REST duration limit. Browser selection prefers Opus/WebM, then Opus/Ogg, then MP4. File extensions and MIME labels alone are insufficient validation.

Success returns `protocolVersion: "voice.v1"`, `transcript` (1–2000 characters, non-whitespace), nullable `languageCode`, and `provider: "sarvam"`. Pydantic validates provider output; Zod validates this browser envelope. See `contracts/voice.v1.schema.json` and shared `fixtures/voice.json` (authored text only). Oversized transcripts fail rather than being truncated into a different question.

Errors use the existing `{error:{code,message,retryable}}` envelope: empty audio/empty recognized text 422, unsupported/mismatched container 415, oversized audio 413, rejected provider audio 422, missing credentials 503, busy/rate-limited 429, provider/network/invalid response 502, provider timeout 504 and upload timeout 408. The framework body limiter may return its standard 413 envelope; the browser handles either shape. Provider response bodies and credentials are never reflected in errors. Empty transcripts are treated as silence; there is no independent speech detector, and nonempty hallucinated transcripts still need user review.

Audio is transient browser/server memory, not logged, written to disk, attached to teaching diagnostics or retained in session state. Only a reviewed/submitted transcript enters the existing temporary teaching conversation. Sarvam receives audio for recognition; its external processing/retention is separate from local storage. Cancellation aborts the browser request and ignores stale responses; an already accepted provider request may finish within its deadline.

## Documented Sarvam fields

The [official REST reference](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) and [REST guide](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api), consulted 2026-11-30, document multipart `file`, `model`, `mode`, `language_code` and the `api-subscription-key` header at `https://api.sarvam.ai/speech-to-text`. English uses `en-IN`/`transcribe`; Hindi uses `hi-IN`/`transcribe`; Hinglish uses `unknown`/`codemix`. Code-mixed output preserves English words in Latin script and Hindi words in Devanagari; this is not a promise of Romanized Hindi. No translation, timestamps, keyterms or invented `hinglish` provider language code are sent. Both allowed models document these modes; actual account/model availability and recognition quality need live testing.

Framework/browser sources: [MDN MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder), [FastAPI body limits](https://fastapi.tiangolo.com/advanced/request-body-limits/) and installed Next.js 16.4.6 rewrite documentation.

## Automated and manual verification

Backend: `cd apps/api; .\.venv\Scripts\python.exe -m pytest -q tests/test_voice.py`. Mocked Sarvam transport covers multipart fields/auth, English/Hindi/Hinglish, empty/malformed output, provider/network/timeout failures, size/container validation, unknown language/origin rejection, capacity/cancellation release, schema fixtures and teaching submission.

Frontend: `npm run test --workspace @chalktalk/web -- src/features/voice/recorder.test.ts`. Fake-device lifecycle tests cover permission denial, late permissions, stale upload responses, size limits, deadlines, microphone cleanup, errors and shared schemas.

Browser: start fixture API/frontend, then `npx playwright test tests/e2e/voice.spec.ts`. These tests use Chromium's synthetic microphone with real MediaRecorder encoding and mocked transcription responses. They prove capture/upload, status display, editable teaching submission, denied-permission fallback, silence errors and stale-result cancellation. They do not prove physical microphone capture, Safari/mobile compatibility or live Sarvam accuracy.

Manual checklist, **pending human execution**:

1. On desktop Chromium at localhost/HTTPS, grant microphone access; hold/release using mouse and Space/Enter. Verify recording indicator, processing status, transcript and microphone release. Repeat with a touch device and Safari/MP4; record browser/device and MIME selected.
2. Save English and say “Explain binary search”; save Hindi and say “द्विआधारी खोज समझाइए”; save Hinglish and say “binary search में sorted array क्यों चाहिए?” Review technical terms and script against actual speech. Correct one transcript, press Ask and verify the submitted question and pending-check answer behavior.
3. Deny permission, disconnect the microphone, submit silence and stop immediately after starting. Verify useful errors or an editable result; typed questions must still work. Flag any provider hallucination on silence.
4. Hold for 25 seconds and verify automatic stop. Cancel during permission, recording and processing; switch tabs, start fresh or change language while processing. No late transcript may populate the new context; microphone indicator must turn off.
5. Use browser offline mode during upload, an invalid server key and a mocked provider 429/500. Verify visible recovery without lost typed input. Inspect network requests: no Sarvam key in browser headers/payloads, no direct browser-to-Sarvam request, no audio retained in application files/logs.
6. Record date, browser/device, selected model, language/mode, actual transcript, elapsed latency, pass/fail and issue details in local private notes. Do not commit recordings, credentials or personal transcripts. Record only sanitized acceptance conclusions in PROGRESS.
