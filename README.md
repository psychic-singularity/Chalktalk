# ChalkTalk AI

A voice-first AI tutor designed to speak while progressively drawing on a structured SVG whiteboard.

**Current release: M1 whiteboard engine.** The repository runs an interactive SVG board with typed JSON commands, Zustand state, KaTeX equations, restricted function plotting, animations and a development playground. FastAPI provides health and canonical board schemas/reference replay. AI teaching, voice, sessions, PDFs and simulations remain unimplemented.

## Prerequisites and versions

Verified on Windows with Node **22.20.0**, npm **10.9.3**, Python **3.12.13**, and uv **0.11.27**. Node/Python selections are in `.node-version` and `.python-version`. Install [Node](https://nodejs.org/) and [uv](https://docs.astral.sh/uv/getting-started/installation/) if unavailable. uv can install Python.

Next.js 16.4.6, React 19.3.1, TypeScript 6.0.3 and Tailwind 4.3.5 are pinned in `apps/web/package.json` and root `package-lock.json`. KaTeX 0.19.1 and bundled Noto Sans/Devanagari fonts support board rendering. Python dependencies are locked in `apps/api/uv.lock`; Zustand owns isolated local board stores.

## Install

Run from the repository root. PowerShell examples:

```powershell
npm ci
uv python install 3.12.13
uv sync --project apps/api --locked
Copy-Item .env.example .env
```

Copy the example only if you do not already have a local `.env`. On macOS/Linux use `cp .env.example .env`; the npm/uv commands are the same. No provider credentials or external services are required.

## Local development

Terminal 1, from the root:

```powershell
cd apps/api
uv run --locked uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Terminal 2, from the root:

```powershell
npm run dev
```

Open [the classroom](http://127.0.0.1:3000). It displays “Backend connected · fixture mode” after a real request through the Next.js rewrite. “Check connection” retries a failed check. Stop either process with Ctrl+C.

With the **development** frontend running, open [the whiteboard playground](http://127.0.0.1:3000/dev/whiteboard). Changing the selected example immediately displays its diagram and loads its JSON. To walk through an example, click **Load example** to reset it, then **Step command**; **Run commands** applies the editor's full command set. Edit the JSON to modify objects by ID. Serialize/restore board snapshots using the second editor. Drag to pan, wheel or +/− to zoom, and Home to reset. The playground is intentionally **404 in production**; the reusable blank board remains on `/`.

See [docs/whiteboard.md](docs/whiteboard.md) for command payloads, limits, extension instructions and safety policy. This playground is a local developer tool, not an AI-generated lesson.

The **Layout · …** examples demonstrate flowcharts, binary trees, arrays, geometry and neural networks. “Show layout bounds” overlays object/group boxes, and “Layout diagnostics” distinguishes mistakes from explicit intentional overlaps. See [docs/diagram-layout.md](docs/diagram-layout.md) for reusable layout helpers and labeled arrows. Existing drawing JSON remains compatible; snapshots may additionally contain optional layout metadata.

- Direct health: [http://127.0.0.1:8000/api/v1/health](http://127.0.0.1:8000/api/v1/health)
- Proxied health: [http://127.0.0.1:3000/api/v1/health](http://127.0.0.1:3000/api/v1/health)
- Backend API documentation: [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)
- Health response: `{"status":"ok","mode":"fixture"}`. This proves process readiness, not provider readiness.

For a production frontend smoke run, stop the frontend dev server, run `npm run build`, then `npm start` from the root. Keep the API running separately. Nothing is deployed by these commands.

## Environment configuration

Both apps load the ignored **root** `.env`; process environment variables take precedence. The backend resolves the file using its source location. Next config uses `@next/env` to load the root file despite the workspace working directory. Use this one file rather than app-specific `.env.local` variants.

| Variable                | Default                                             | Behavior                                                                                                    |
| ----------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `APP_MODE`              | `fixture`                                           | Strict `fixture` or `live`; exposed in health, not an AI integration switch in M0                           |
| `CORS_ALLOWED_ORIGINS`  | `["http://localhost:3000","http://127.0.0.1:3000"]` | JSON array of explicit HTTP(S) origins, no path or wildcard; `[]` permits no cross-origin clients           |
| `API_INTERNAL_BASE_URL` | `http://127.0.0.1:8000`                             | Server-only HTTP(S) origin used by Next's `/api/v1/:path*` rewrite; no credentials, path, query or fragment |

Restart both apps after editing configuration. Rebuild the production frontend if its rewrite destination changes. Invalid mode/origin configuration fails startup. CORS allows GET without credentials for M0; expand methods when new APIs are implemented. Same-origin proxy requests do not require browser CORS permission.

Never prefix credentials with `NEXT_PUBLIC_`. No provider secrets are currently read or required. Provider model/voice and credential configuration arrives with M2/M3; Qdrant/embedding configuration arrives with M6.

## Verification commands

From the root:

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run format:check
```

Backend, from `apps/api`:

```powershell
uv run --locked pytest
uv run --locked ruff check .
uv run --locked ruff format --check .
uv run --locked python -m app.export_contracts --check
```

To format, run `npm run format` at the root and `uv run --locked ruff format .` in `apps/api`. Python checks use workspace-local pytest temporary files so restricted environments do not need access to a global temp directory.

Browser tests require **both apps already running** on the default ports and `APP_MODE=fixture`. From the root:

```powershell
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path (Get-Location) '.cache/playwright'
npx playwright install chromium
npm run test:e2e
```

Keep the same `PLAYWRIGHT_BROWSERS_PATH` for installation and testing. On macOS/Linux use `export PLAYWRIGHT_BROWSERS_PATH="$PWD/.cache/playwright"` instead of the PowerShell line. Downloading Chromium is a one-time setup per Playwright version. Browser tests verify the real health/proxy path plus a deliberately unavailable API error state.

M1 browser tests also verify all diagrams, progressive strokes/reduced motion, object mutations, invalid input, snapshots, pan/zoom and responsive scaling. If the dev server uses another port, set `$env:E2E_BASE_URL = 'http://127.0.0.1:3001'` before testing. For `npm start`, set `$env:E2E_PRODUCTION = '1'`: production health/gating checks run and development-only cases are skipped. Remove that variable before testing development again (`Remove-Item Env:E2E_PRODUCTION -ErrorAction SilentlyContinue`).

## Contract parity

`apps/api/app/schemas/health.py` is canonical. `python -m app.export_contracts` (from `apps/api`) updates `contracts/health.v1.schema.json`. Its `--check` mode detects stale exports. Zod's structural JSON Schema must match it; both languages validate `fixtures/health.json`. Descriptive titles/schema-dialect metadata are excluded from the structural comparison.

M1 adds `drawing-command.v1.schema.json` and `board-document.v1.schema.json`, generated by the same exporter. Both languages validate shared command cases and replay them against reviewed expected snapshots. Runtime refinements enforce geometry, math grammar and state constraints beyond structural JSON Schema. Teaching/audio/session envelopes remain future specifications; no board HTTP API or server session storage exists yet.

## Repository and development guide

- `apps/web`: Next.js App Router, classroom, custom SVG board, command validation/reducer/Zustand, safe math/KaTeX, dev playground and frontend tests.
- `apps/api`: FastAPI health/configuration, canonical schemas/export, Python board/math reference implementation and pytest.
- `contracts`, `fixtures`, `tests/e2e`: versioned health/board schemas, shared payloads/replay snapshots and browser tests.
- Future player/session/provider/simulation/storage folders remain reserved with `.gitkeep`; `.data` is ignored runtime space.
- Dependencies, local tool downloads, environment files, caches, audio/uploads and test artifacts are ignored. Never commit recordings, student PDFs or credentials.

Read [AGENTS.md](AGENTS.md) before changing code, then [PROJECT.md](PROJECT.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [PROGRESS.md](PROGRESS.md) and [DECISIONS.md](DECISIONS.md). M2 is next, only when requested. Live provider access, multilingual speech alignment, audio probing, embeddings, student-work interpretation and hosting remain unresolved. M1 animations are cosmetic; audio-driven timing arrives at M4. Plotting is a bounded sampler, and text layout is approximate within explicit boxes.
