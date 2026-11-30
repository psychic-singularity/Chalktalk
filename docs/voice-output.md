# Segment speech synthesis and synchronized playback

Responsiveness follow-up (D37): the current player prefetches one successor's TTS while speech plays and starts new lessons automatically when enabled. Canonical delivery remains ordered; future audio/drawings wait for acknowledgement. Generation uses explicit prospective context, not false delivered history. New bundled session/turn responses, preparingIndex polling, cancellation and timing instrumentation are documented in [pipeline performance](pipeline-performance.md). This supersedes the older load-one-segment-after-delivery description below.

M4 update: [synchronization](synchronization.md) now adds paired SegmentPlan/BoardDocument synthesis inputs and optional timeline.v1 output. The body limit is 1,200,000 bytes to accommodate bounded snapshots. Original TTS alignment resolves Unicode phrase occurrences; progressive drawings follow currentTime and seeking replays the snapshot deterministically. Whole-step server delivery still waits for ended. Narration-only clients remain compatible; partial-prefix reconciliation remains M5. This extends the original M3-only boundary. The circle demo includes a separately labeled silent fixture; live speech quality remains unverified.

Implemented: backend ElevenLabs synthesis with original/normalized character alignment, one short narration per request, sequential browser playback, explicit play/pause/resume/stop and text recovery. M4 precise drawing synchronization is implemented; M5 partial-prefix reconciliation remains unimplemented. A whole whiteboard step is committed through the existing text-delivery endpoint **after its audio ends**, never from a text-length timer. M4 previews now draw at aligned phrases; server commitment retains that whole-step boundary.

## Configuration

Set backend-only `ELEVENLABS_API_KEY` and an account-accessible `ELEVENLABS_VOICE_ID` in ignored root `.env`; restart FastAPI. No voice is silently selected and no paid fallback is attempted. Default model: `eleven_flash_v2_5`. Explicit `eleven_multilingual_v2` is also supported. `ELEVENLABS_LANGUAGE_CODE=auto` uses the session's `en`/`hi` preference with Flash; Hinglish omits the provider language code to permit mixed speech. Override `en`/`hi` to enforce that language on Flash. Multilingual v2 auto-detects: its documented API does not support `language_code`, so the adapter omits it. Voice/language/pronunciation availability still requires live account testing.

The existing locked `httpx2` REST transport is reused. No ElevenLabs SDK or other dependency was added. Credentials are never exposed to the browser, included in cache keys, reflected in errors or logged.

## HTTP and service contracts

`POST /api/voice/synthesize` accepts JSON:

```json
{
  "narration": "Let's compare the current value.",
  "language": "en",
  "cacheable": false
}
```

`narration` uses the existing teaching protocol's 1–600 character bound, with blank input rejected. Language is `en`, `hi` or `hinglish`, default Hinglish. `cacheable` defaults false. Unknown fields are rejected. The route has a 1,200,000-byte body limit and the same explicit-origin/no-store policy as speech input. It does not create teaching history or mutate session state. The classroom passes the next validated segment and canonical starting snapshot alongside narration, never a full lesson or student recording.

FastAPI calls the [official timestamp endpoint](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps): `POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps`, query `output_format=mp3_44100_128`, header `xi-api-key`, JSON `text`, `model_id` and supported optional `language_code`. The [model documentation](https://elevenlabs.io/docs/overview/models) describes Flash v2.5 and Multilingual v2. Sources consulted 2026-11-30. No undocumented timestamp switches, text-normalization assumptions or enterprise-only zero-retention option are sent.

Response fields preserve the documented provider names: `audio_base64`, `alignment` and nullable `normalized_alignment`, plus our `protocolVersion: "synthesis.v1"`, `mimeType: "audio/mpeg"`, `provider: "elevenlabs"`. Both alignment objects contain `characters`, `character_start_times_seconds` and `character_end_times_seconds`. Arrays must be nonempty, equally sized, bounded to 2400 entries, finite, nonnegative, monotonic and ordered start ≤ end. The service requires original alignment; missing/null original alignment returns an actionable error even though the provider schema permits it. Missing normalized alignment becomes null. Original and normalized character strings may differ; neither is substituted for the other. M4 maps original alignment entries to Unicode phrase spans and rejects changed content or number expansion without a span map.

Pydantic validates requests/provider data and Zod validates browser payloads. Audio must be valid base64 with an MP3 container/frame prefix. Encoded audio is limited to 2 million characters, streamed provider JSON to 2.5 MB, alignment times to 60 seconds, and decoded browser media duration to 60 seconds. These are safety bounds, not a claim that segments meet the proposed 4–12 second teaching target or that backend alignment endpoints equal decoded media duration. Browser media errors fail visibly. Transport timeout is 25 seconds, outer provider deadline 30 seconds, browser request deadline 35 seconds, and provider concurrency is two requests per API process. No automatic retries consume extra credits. Rate/capacity errors return 429/Retry-After, missing configuration 503, provider/validation/network failures 502 and timeout 504, using sanitized application errors.

## Cache and privacy

Upstream HTTP 402 is preserved as `tts_payment_required` with fixed plan/credits/voice-access guidance. It means synthesis was rejected before audio was returned, not an autoplay failure. The observed local live check returned this error; account/voice metadata access was denied, so the exact billing/access condition remains unverified. Account restrictions require an account-side resolution or explicitly selected eligible voice; no paid upgrade or voice fallback is automatic.

A later live check returned HTTP 404 / `voice_not_found`, without audio. The service now maps upstream 404 to application 502 / `tts_configuration_not_found`, naming the voice-ID/model settings; it does not echo the provider body. Correcting the voice ID may still expose the earlier payment restriction. These separate failed checks do not establish a successful live account/voice combination. See the authoritative PROGRESS handoff before retrying.

`TTS_CACHE_ENTRIES=0` disables caching by default. To reuse known generic narration, set it to 1–64 and explicitly send `cacheable: true`. The classroom never opts student-specific narration into caching. Cache entries are in memory only, LRU/TTL bounded by the configured entry count, an 8 MiB serialized-response budget and `TTS_CACHE_TTL_SECONDS` (default 300, range 1–3600). SHA-256 keys include narration, effective language, voice and model; no credentials or plaintext narration keys. Returned values are copied to avoid mutation of cached alignment. Expired entries are cleared on access and the lifecycle sweeper; shutdown clears all entries. No recordings/generated audio are written to disk or committed. ElevenLabs processes submitted narration under its own account retention terms; this implementation does not claim provider-side zero retention.

## Playback lifecycle

`SpeechPlayer` is a reusable serial queue with at most one current and one pending segment. It loads one segment at a time, retaining its alignment metadata for the duration of playback. `pause` works during loading or playback; `resume` reuses the same audio without resynthesis. A rejected [HTMLMediaElement.play()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play) with `NotAllowedError` shows a Resume control, whose user gesture retries playback directly. Other decode/network/provider errors stop the queue with a text fallback. Object URLs, event handlers and audio buffers are released after completion/stop; stale fetch, play-promise and ended callbacks cannot restart or acknowledge stopped playback.

`LessonAudio` reads the canonical store's next ready segment. Only `ended` invokes existing whole-segment delivery; successful delivery permits incremental server generation and playback of the next segment. Manual Show next segment is disabled during automatic audio, and becomes available again on stop/failure. Pause/stop before the end leaves the pending whole step uncommitted; replay starts it from the beginning. Already delivered steps stay committed. Session/turn/epoch replacement, expiry, unmount and pagehide cancel local playback/loading. In-flight server/provider requests may still finish within their bounds, but late browser results are discarded. Delivery already submitted cannot be undone by stopping audio; partial audio prefix handling belongs to M5.

Live ElevenLabs synthesis is explicitly labeled even for fixture teaching. Without credentials, text teaching stays available; the M4 demo adds a separately labeled silent synthetic timing fixture. Existing keyless text fixtures remain working.

## Verification and manual acceptance

Run API mocked checks with `.venv/Scripts/python.exe -m pytest -q tests/test_tts.py tests/test_voice.py tests/test_health.py` from `apps/api`. Run frontend checks with `npm run test --workspace @chalktalk/web -- src/features/voice/speech.test.ts src/features/voice/recorder.test.ts src/features/session/session.test.ts`. Shared `fixtures/synthesis.json` contains authored text and mock MP3-header bytes, not speech or personal audio.

With both fixture servers running, `npx playwright test tests/e2e/tts.spec.ts` exercises actual Chromium MP3 decode/play/pause/resume/ended and whole-step delivery. Its silent MPEG frames are authored/generated in memory, and synthesis responses and one playback rejection are mocked. This proves browser control flow, not live synthesis, pronunciation or real-world autoplay policies.

Manual acceptance remains pending: configure an accessible voice/key, then review English/Hindi/Hinglish pronunciation and returned original/normalized characters/timestamps over two or more short segments. Verify a fresh browser's actual autoplay restriction recovery, pause/resume position, stop during synthesis/playback, new-session/expiry cancellation, missing/invalid key and 429 recovery, and text delivery after failure. Record sanitized device/browser/model/voice-ID/language/latency conclusions in PROGRESS; do not save student content, credentials or generated speech to version control. M4 separately verifies media-clock dispatch timing with silent fixtures; live spoken-phrase accuracy remains open.
