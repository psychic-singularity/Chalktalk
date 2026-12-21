# ChalkTalk AI

ChalkTalk AI is a voice-first tutor that draws on an SVG whiteboard as it explains a concept. Ask a question in English, Hindi or Hinglish, interrupt to clarify a step, then continue from the diagram already on screen.

## Demo (2:37)

https://github.com/user-attachments/assets/8bd0602f-c207-4332-b3b1-2674bce6d28b

[Run locally](#run-with-docker) · [Architecture](#architecture) · [Suggested improvements](#suggested-improvements)

## Run with Docker

From the repository root, run the following with Docker Desktop (Linux containers) or Docker Engine with Compose v2+.

```sh
docker compose up
```

Open [ChalkTalk](http://localhost:3000). The first build downloads images and locked dependencies. Compose starts the web app after the API passes its [health check](http://localhost:8000/api/v1/health). You can inspect the endpoints in the [API docs](http://localhost:8000/docs).

### Try a lesson without API keys

With no environment overrides, the app starts in **Demo** mode using authored lessons. No `.env` file is required.

1. Uncheck **Speak new lessons automatically** and select **Start session**.
2. Enter **Explain binary search** and select **Ask**.
3. Select **Show next segment** to advance the explanation and see the first drawing. Continue one step at a time and answer any comprehension checks.

Try Pythagoras or TCP congestion control next. To see how strokes follow playback without using a speech provider, open the [synchronization demo](http://localhost:3000/sync-demo) and choose the silent fixture.

Speech input and output are configured independently of teaching mode. Missing credentials produce a **key not set** message. Text lessons remain available in Demo mode. A healthy API does not verify provider access, credits or voice quality.

```sh
docker compose up --build -d     # rebuild after source changes
docker compose logs -f api web  # inspect startup errors
docker compose down            # stop this Compose application
```

Default ports are 3000 (web) and 8000 (API). Stop a conflicting local dev server, or set WEB_PORT/API_PORT in .env. If changing the web port, update CORS_ALLOWED_ORIGINS to include that exact localhost/127.0.0.1 origin. Docker always uses its private http://api:8000 rewrite destination; the host API_INTERNAL_BASE_URL setting is only for native development. No source directory or .env file is mounted into either container. One API worker preserves the existing in-memory session ownership.

## What works today

- **Teaching** supports short lessons, follow-up questions and comprehension checks. Choose authored fixtures or configure a live provider for structured responses.
- **Whiteboard** supports shapes, text, KaTeX equations, bounded function plots, highlights and deterministic layouts for small graphs and arrays. Pan, zoom or use **Fit diagram** to inspect a scene.
- **Playback** draws progressive strokes at spoken cues. Pause, resume or seek within the current segment. Seeking rebuilds the scene from the segment’s starting snapshot.
- **Interruption** lets you press the microphone during generation, synthesis or playback. The tutor can answer a question about the current diagram and continue the original lesson. After the final spoken clarification finishes and the server acknowledges it, the lesson can resume automatically. For text-only answers, select **Resume lesson**. Pending checks wait for the student.

**Evidence and limits.** The [verification log](PROGRESS.md) records a keyless Docker walkthrough, controlled interruption tests and silent browser timing checks. Live multilingual narration correctness, spoken cue accuracy and physical microphone quality still need validation. This local MVP has no authentication, durable storage or PDF retrieval. Refreshing the page loses access to the current lesson. Restarting the API clears its sessions.

## Architecture

```mermaid
flowchart LR
    Browser["Browser<br/>React, Zustand, SVG and KaTeX"] -->|REST| Web["Next.js<br/>same-origin rewrites"]
    Web -->|"/api/v1/* and /api/voice/*"| API["FastAPI<br/>Pydantic validation"]
    API <--> State["In-memory session<br/>board, history and checks"]
    API --> Fixtures["Authored lessons"]
    API --> Teaching["Live teaching<br/>OpenRouter or Gemini"]
    API --> STT["Transcription<br/>Sarvam"]
    API --> TTS["Timestamped speech<br/>ElevenLabs"]
```

The [Next.js frontend](apps/web/src/features) uses TypeScript, React, Tailwind CSS and Zustand. Zod validates responses against the browser contracts. The [Python API](apps/api/app) owns credentials, session history and the authoritative board. Pydantic models, [versioned JSON schemas](contracts) and [shared fixtures](fixtures) keep the two sides aligned.

### How a lesson reaches the board

1. **Ask.** The browser sends text or records a push-to-talk question for server-side transcription. Next.js forwards requests through [same-origin rewrites](apps/web/next.config.ts). The client uses bounded polling while a segment is being prepared.
2. **Plan.** The API validates a short teaching step and compiles [structured visual actions](docs/teaching-actions.md) into drawing commands with stable object IDs. [Layout helpers](docs/diagram-layout.md) place objects and route connectors. The [renderer](docs/whiteboard.md) never executes model code or accepts raw model HTML or SVG.
3. **Play.** For narration, the [timeline compiler](apps/api/app/services/timeline.py) matches drawing cues to ElevenLabs character timestamps. The browser uses [audio playback time](docs/synchronization.md) to drive the drawing. It can [prepare one segment ahead](docs/pipeline-performance.md) while the current one plays.
4. **Commit or interrupt.** Normally the server commits a spoken step after playback ends. A microphone press stops playback and cancels pending work immediately. The server checks the playback position against the registered timeline and retains only the drawing operations already applied and the words heard so far. Partial steps earn no comprehension credit. [Resume](docs/sessions.md) starts a fresh turn on that board. Turn IDs, session epochs and revisions prevent late responses from changing the resumed lesson.

See the [architecture and contracts](ARCHITECTURE.md), [decision log](DECISIONS.md) and [roadmap](ROADMAP.md) for design history and future scope.

## Suggested improvements

1. **Verify teaching accuracy across languages.** Use the same binary search, Pythagoras and TCP questions in all three language settings. Score factual accuracy, diagram consistency and answers to follow-up questions separately.
2. **Measure live playback on real devices.** Compare a spoken cue with the first visible stroke, then interrupt mid-stroke. Record timing and whether the resumed lesson skips or repeats a step. Include slow connections and browser autoplay restrictions.
3. **Recover lessons after refresh.** Start with reconnecting to a still-running API session. Restore the last acknowledged board revision and pending check, then test that stale audio and drawing events cannot replay.

## Optional environment setup

Copy [`.env.example`](.env.example) to `.env` at the repository root only if the file does not already exist. Leave unused keys blank. The default OpenRouter configuration requests `nvidia/nemotron-3.5-lightning` through Fireworks with reasoning disabled. Live teaching errors do not silently switch to fixtures.

| Feature                    | Configuration                                                                                              |
| -------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Keyless demo               | APP_MODE=fixture (default)                                                                                 |
| Live OpenRouter teaching   | APP_MODE=live, TEACHING_PROVIDER=openrouter, OPENROUTER_API_KEY                                            |
| Model selection            | OPENROUTER_MODEL, OPENROUTER_UPSTREAM, OPENROUTER_REASONING; choose an eligible structured-output endpoint |
| Optional legacy Gemini     | TEACHING_PROVIDER=gemini, GEMINI_API_KEY, GEMINI_MODEL                                                     |
| Voice input                | SARVAM_API_KEY; SARVAM_MODEL defaults to saaras:v4                                                         |
| Voice output               | ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID; model/language settings in the example                            |
| Native API rewrite         | API_INTERNAL_BASE_URL=http://127.0.0.1:8000; Docker fixes this to http://api:8000                          |
| Origins and ports          | CORS_ALLOWED_ORIGINS JSON array; WEB_PORT/API_PORT for Compose                                             |
| Optional diagnostics/cache | TEACHING_DIAGNOSTICS=false; TTS_CACHE_ENTRIES=0 and TTS_CACHE_TTL_SECONDS=300                              |

Restart/recreate services after environment changes. Compose reads root .env if present, with shell variables taking precedence. Run docker compose up -d --force-recreate after editing runtime keys. Never put secrets in NEXT_PUBLIC_ variables, Docker build arguments, screenshots or committed files. .gitignore excludes .env variants/private key files; .dockerignore excludes them from build context. Do not commit student recordings, generated audio, personal histories or diagnostics.

## Native development

Prerequisites: Node 22.20.0/npm 10 and Python 3.12 with uv. From the repository root:

```sh
npm ci
uv sync --project apps/api --locked
```

In separate terminals:

```sh
cd apps/api
uv run --locked uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

```sh
npm run dev
```

No .env is needed for native fixture mode either. Existing root .env settings override defaults. The whiteboard development playground is available at /dev/whiteboard only in development builds. Docker runs the production frontend, so that route is intentionally unavailable there.

## Verification

```sh
npm test
npm run typecheck
npm run lint
npm run build
cd apps/api
uv run --locked pytest -q
uv run --locked python -m app.export_contracts --check
```

For a focused check of configuration and missing keys, run `uv run --locked pytest tests/test_submission_startup.py -q` from `apps/api`. Provider tests use mocked transports by default. Live tests require explicit opt-in. The [Playwright walkthrough](tests/e2e/submission.spec.ts) runs against an isolated keyless Compose stack with `SUBMISSION_E2E=1` and `E2E_BASE_URL` set to the web origin.
