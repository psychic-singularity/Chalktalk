# ChalkTalk AI

ChalkTalk is a voice-first AI tutor with an interactive SVG whiteboard. Students can ask in English, Hindi or Hinglish, watch incremental diagrams, interrupt an explanation with a doubt, and continue the original lesson. This repository is the existing hackathon MVP, packaged for local Round 2 review.

## Run with Docker

Install Docker Desktop with Linux containers (or Docker Engine with Compose v2+), then run from the repository root:

```sh
docker compose up
```

Open **http://localhost:3000**. The API is at **http://localhost:8000/docs** and health at **http://localhost:8000/api/v1/health**. Compose builds both images on first use and waits for API health before starting the frontend. Initial builds require internet access to download public images and locked dependencies.

**No .env file or API key is required to start.** The default is visibly labeled fixture/Demo teaching, with authored text lessons and working whiteboard interactions. For a fully keyless walkthrough, uncheck **Speak new lessons automatically**, select **Start session**, ask about binary search, Pythagoras or TCP congestion control, then choose **Show next segment**. Fixtures are never presented as live AI output.

Live microphone transcription and narration need their provider configuration. Without it, those features report **key not set** and retain text teaching; the application stays available. A configured but invalid key may instead produce a provider authentication error. Startup/health do not prove valid credits, model access or speech quality.

```sh
docker compose up --build -d     # rebuild after source changes
docker compose logs -f api web  # inspect startup errors
docker compose down            # stop this Compose application
```

Default ports are 3000 (web) and 8000 (API). Stop a conflicting local dev server, or set WEB_PORT/API_PORT in .env. If changing the web port, update CORS_ALLOWED_ORIGINS to include that exact localhost/127.0.0.1 origin. Docker always uses its private http://api:8000 rewrite destination; the host API_INTERNAL_BASE_URL setting is only for native development. No source directory or .env file is mounted into either container. One API worker preserves the existing in-memory session ownership.

## Implemented features

- English/Hindi/Hinglish lesson preferences, incremental teaching and comprehension checks.
- Custom SVG whiteboard with stable object IDs, shapes, text, KaTeX equations, bounded function plots, highlights, pan/zoom and Fit diagram.
- Validated visual actions and deterministic small graph/array layouts; existing objects remain stable during narration.
- Configurable OpenRouter structured teaching; optional explicitly selected legacy Gemini.
- Sarvam push-to-talk transcription and ElevenLabs timestamped narration when configured.
- Audio-clock drawing synchronization, progressive strokes, pause/resume, current-segment seeking and ordered bounded prefetch.
- Contextual interruptions with preserved board prefixes, focused answers and lesson continuation. Checkpoints still wait for the student.
- Labeled offline text fixtures and a separately labeled silent synchronization demonstration at /sync-demo.

These are implementation capabilities, not a claim of verified live teaching correctness. PDF upload/retrieval, authentication, durable sessions and deployment infrastructure are not implemented. Reloads, API restarts and container replacement lose in-memory sessions. See [PROGRESS.md](PROGRESS.md) for actual acceptance evidence and known provider/audio limitations.

## Architecture and dependencies

```text
Browser -> Next.js same-origin /api rewrite -> FastAPI
           React / TypeScript / Zustand       Pydantic validation
           custom SVG + KaTeX                 session/teaching state
           actual media clock                 configurable providers
```

The backend owns provider credentials, teaching validation, canonical session history and board state. The browser owns capture, audio playback and the optimistic SVG view. Communication uses REST and bounded polling. Models cannot execute code or supply raw SVG/HTML. Docker packages this existing architecture without adding a database, proxy service or alternate playback system.

Dependencies are locked in package-lock.json and apps/api/uv.lock: Next.js, React, TypeScript, Tailwind CSS, Zustand, Zod, KaTeX and bundled Noto fonts; Python 3.12, FastAPI, Pydantic/pydantic-settings, Uvicorn and httpx2. Docker uses Node 22.20.0, Python 3.12.13 and uv 0.11.27. Tests use Vitest, pytest and Playwright; linting uses ESLint/Ruff/Prettier. No paid package is required.

Further details: [ARCHITECTURE.md](ARCHITECTURE.md), [teaching contracts](docs/teaching-actions.md), [whiteboard](docs/whiteboard.md), [layout](docs/diagram-layout.md), [synchronization](docs/synchronization.md), [sessions](docs/sessions.md), [pipeline measurements](docs/pipeline-performance.md).

## Optional environment setup

Copy .env.example to a root .env **only if one does not already exist**. Leave unused keys blank. The example contains every backend setting plus native frontend and Compose configuration. Blank values are intentional placeholders so copying it still starts safely in Demo mode.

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

Submission-specific configuration/missing-key checks: from apps/api run uv run --locked pytest tests/test_submission_startup.py -q. Existing provider tests use mocked transports; optional live tests require explicit opt-in. Current Docker startup evidence and remaining blockers are recorded at the top of [PROGRESS.md](PROGRESS.md). This project is a local prototype, not an authenticated production deployment.
