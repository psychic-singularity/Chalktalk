# ChalkTalk AI

Hackathon presentation update: the classroom now prioritizes a warm whiteboard beside the conversation, with voice/playback controls below and session settings in a disclosure. Reusable centered node labels, compact semantic array labels, centered graph placement and supporting annotation bands improve multiple lesson types. **Fit diagram** changes only the camera. See [layout behavior and acceptance](docs/diagram-layout.md) and current [PROGRESS](PROGRESS.md). No new dependencies or providers were added.

A voice-first, multilingual, adaptive AI teacher being built for Indian learners studying English-medium resources in a more comfortable spoken language, with synchronized SVG explanations.

**Current work: M5 push-to-talk interruption and lesson resume implemented with controlled acceptance.** Press the microphone during teaching to stop audio/drawings immediately, preserve the registered applied prefix and ask a contextual doubt. Resume lesson creates a fresh turn using the original lesson and preserved board; see [sessions and interruptions](docs/sessions.md). M4 media-clock strokes and seeking remain available, with the circle demo at `/sync-demo`. Normal steps commit after playback ends; interruption commits only the validated applied prefix and heard text. Live Sarvam/ElevenLabs require eligible configured credentials. Text teaching remains available. M2 narration quality, live physical-device/voice acceptance, refresh recovery, PDF retrieval and deployment remain open. The measured 0.145 ms audio endpoint mismatch is corrected with a bounded 1 ms tolerance (D39); live replay remains pending. Models and dependencies were not changed. See [PROGRESS.md](PROGRESS.md) for exact evidence.

## Prerequisites and versions

Lesson responsiveness now uses one-ahead preparation and optional automatic speech. [Measured pipeline results](docs/pipeline-performance.md) cover the same three lessons before/after optimization, with provider-call counts, latency distributions and explicit fixture/live boundaries. Expand “Playback timing measurements” in the classroom for memory-only numeric diagnostics.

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

| Variable                | Default                                             | Behavior                                                                                                     |
| ----------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `APP_MODE`              | `fixture`                                           | Selects fixture/live teaching; speech services remain explicitly live when used                              |
| `CORS_ALLOWED_ORIGINS`  | `["http://localhost:3000","http://127.0.0.1:3000"]` | JSON array of explicit HTTP(S) origins, no path or wildcard; `[]` permits no cross-origin clients            |
| `API_INTERNAL_BASE_URL` | `http://127.0.0.1:8000`                             | Server-only origin for `/api/v1/:path*` and `/api/voice/:path*` rewrites; no credentials/path/query/fragment |

Restart both apps after editing configuration. Rebuild the production frontend if its rewrite destination changes. Invalid mode/origin configuration fails startup. CORS allows GET/POST/PATCH for configured origins without credentials. Same-origin proxy requests do not require browser CORS permission.

Never prefix credentials with `NEXT_PUBLIC_`. Keyless text fixtures need no secrets. Live teaching uses `APP_MODE=live`, `TEACHING_PROVIDER=openrouter` and server-only `OPENROUTER_API_KEY` with an explicitly eligible model/upstream. Code/example defaults are Nemotron 3.5 Lightning/Fireworks; preserve existing user overrides rather than replacing them from this example. A key alone does not establish endpoint/schema compatibility or credits. Restart the API after changes, then select **Start session**, type a question and click **Ask**. **Show next segment** delivers text/drawings; **Play lesson audio** delivers each whole step after narration ends. Legacy Gemini requires explicit selection and its own key/model. Speech configuration is in [voice input](docs/voice-input.md) and [voice output](docs/voice-output.md). M6 retrieval is future work; Qdrant/embedding infrastructure are not prerequisites.

OpenRouter defaults to the Fireworks upstream for enforced structured output, with no upstream fallback; D27 allows explicit alternatives. One model-declared visual reason is spoken and compiled into the batch cue; all actions/references still pass canonical validation. If the API restarts during development, refresh and **Start session** again because sessions are in memory. A visible HTTP 429 means the provider rate limit was reached; wait before retrying. Full BFS lesson quality remains under review even though initial live Ask/drawing is verified.

The adapter now reports precise validation categories such as invalid_source_reference, invalid_student_evidence, invalid_object_revision and duplicate_visual. Backend logs contain stage/code/path/attempt metadata without questions, keys or generated content. A failed repair preserves the delivered board. An internal engine failure is identified separately instead of being retried as a model mistake.

Model experiments use explicit server-only settings; restart the API and start a fresh session afterward. These are code defaults, not a report of the current local `.env`:

```dotenv
OPENROUTER_MODEL=nvidia/nemotron-3.5-lightning
OPENROUTER_UPSTREAM=Fireworks
OPENROUTER_REASONING=disabled
```

OPENROUTER_MODEL accepts a bounded provider/model slug, including :free. Set OPENROUTER_UPSTREAM=auto to omit a specific upstream, and OPENROUTER_REASONING=default to let the model choose its reasoning default (enabled is also supported). Parameter support and no-fallback rules stay enforced. These settings enable testing, not a compatibility guarantee. The Gemma 4 31B free candidate returned HTTP 404 during a comparison under the strict settings; it is not a verified replacement. That historical comparison predates the current local Gemma `:free` override and does not verify the current endpoint. Code defaults remain unchanged; see PROGRESS.md for the loaded configuration and evidence.

The live teacher uses [generic keyed visual actions and bounded semantic graph definitions](docs/teaching-actions.md). Repeating an ensure reuses the same object; the server owns UUIDs, placement, updates and cue compilation. Graphs, workflows, geometric figures, equations and plots share one compiler. Breadth-first/depth-first traversal facts are computed from supplied graph data, without topic-name branches. Catalog bindings commit only with delivered segments. Unknown/conflicting/deleted keys, protected student work and blocked layouts fail explicitly. The browser renderer and fixture lessons remain unchanged.

Recent live checks completed interactive turns ending at a comprehension question; they do not prove complete lesson quality. For legacy/non-graph intents the model can still choose unnecessary keys or omit appropriate computation actions. Bounded semantic BFS/DFS graphs advance automatically, but narration can still be wrong; human/content evaluation remains required. See PROGRESS for actual test counts and limitations.

## Text teaching demo (M2.1)

With both apps running in fixture mode, open the classroom, select language/starting level and Start session. Try binary search in Hinglish, step-by-step Pythagoras, TCP congestion control or gradient descent. Show next segment delivers one validated short narration/drawing step; later steps update existing IDs. Lesson objectives and the optional outline appear after delivery. Start fresh for another example if its geometry needs occupied space; the existing scene is preserved. Polling alone never commits drawings.

Follow up with “Why is sorted order important here?” after binary search, or “Highlight the curve showing congestion window” after TCP. The binary-tree example still supports “Explain the left node” and “Remove the right subtree”; Pythagoras supports “Highlight the second equation”. Ambiguous descriptions clarify. Type your question or use Hold to talk with backend `SARVAM_API_KEY` configured. Review the editable transcript, then press Ask. Optional Lesson topic explicitly starts a different topic; ordinary follow-ups retain the current lesson.

Open Scripted concept check answers and use the disclosed wrong/correct binary-tree reasoning to observe a visible leaf counterexample and a suspected misconception revised to dismissed. This remains a labeled authored demo. In live mode, Answer this check links the next answer to a delivered comprehension question; model understanding updates must quote the student's actual answer and are labeled provisional. Pace/captions are stored preferences for future audio. All delivered text stays visible. Reload/Start fresh session starts independently; idle sessions expire after 60 minutes and process restart loses memory. Use one API worker. D22/D23 and ARCHITECTURE document the text-only delivery contract and bounded caller-provided source context (no PDF upload/retrieval yet).

To intentionally regenerate the reviewed tree geometry through the existing layout helpers in PowerShell: `$env:UPDATE_TEACHING_FIXTURE='1'; npm run test --workspace @chalktalk/web -- src/features/session/demo-board.test.ts`; then remove the environment variable and review `fixtures/teaching-tree.json`. Normal tests only compare the fixture.

The additional M2.1 scenes use `src/features/session/teaching-scenes.test.ts` with the same explicit update flag; review `fixtures/teaching-scenes.json`. Normal tests never rewrite fixtures.

Optional paid live check, from `apps/api` after setting server-only `OPENROUTER_API_KEY` in ignored root `.env`:

```powershell
$env:RUN_OPENROUTER_SMOKE='1'
.\.venv\Scripts\python.exe -m pytest tests/test_openrouter.py::test_optional_live_openrouter_smoke -q
Remove-Item Env:RUN_OPENROUTER_SMOKE
```

Default tests mock transports and skip live smoke tests. The OpenRouter smoke checks one safe English binary-search segment through actual schema/application validation; it does not establish all multilingual/pedagogical scenarios. Review those separately before claiming live acceptance. Never commit credentials or provider/private student payloads.

## Verification commands

Visual teaching evaluation and its observed limitations: [docs/teaching-evaluation.md](docs/teaching-evaluation.md). From `apps/api`, run `.\.venv\Scripts\python.exe -m app.evaluate_teaching` for the eight authored fixture cases. Add `--mode live` only after configuring credentials for the selected teaching provider to explicitly evaluate actual provider generations. The reports check purpose/trigger links, visual stages, brief labels, terms and reuse; conceptual accuracy and Hindi/Hinglish naturalness still need human review. No live comparison was run during the coherence refinement.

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

The exporter checks eleven schemas: health, drawing-command, board-document, session, turn, segment-plan, teaching-context, visual-actions, voice, synthesis-request and synthesis. Pydantic modules under `apps/api/app/schemas` own the contracts; Zod and shared authored fixtures check browser boundaries. Runtime refinements enforce geometry, math grammar, state and alignment constraints beyond structural JSON Schema. Server sessions are authoritative and memory-only. Richer aligned-segment/interruption/document contracts in ARCHITECTURE are explicitly proposed, not implemented services.

## Repository and development guide

- `apps/web`: Next.js App Router, classroom, custom SVG board, command validation/reducer/Zustand, safe math/KaTeX, dev playground and frontend tests.
- `apps/api`: FastAPI configuration/routes, temporary teaching sessions, provider adapters, voice services, canonical schemas/export, board/math validation and pytest.
- `contracts`, `fixtures`, `tests/e2e`: versioned teaching/voice/board contracts, authored shared payloads/replay snapshots and browser tests.
- Browser capture/playback lives in `apps/web/src/features/voice`; unrelated simulation/storage placeholders remain future work. `.data` is ignored runtime space.
- Dependencies, local tool downloads, environment files, caches, audio/uploads and test artifacts are ignored. Never commit recordings, student PDFs or credentials.

Read [AGENTS.md](AGENTS.md), then [PROJECT.md](PROJECT.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [PROGRESS.md](PROGRESS.md) and [DECISIONS.md](DECISIONS.md). The authoritative PROGRESS handoff gives current settings, scoped evidence and the exact next stabilization task. M3 input/TTS/playback are implemented but live acceptance remains partial; historical TTS probes failed for payment/access and missing voice, while later user feedback reports usable playback with an unresolved metadata-validation error. M4 timing now has mocked-clock and real silent-MP3 browser acceptance; live semantic timing remains unverified. Live multilingual alignment quality, normalized-number span mapping, backend audio probing, retrieval and hosting remain open. Qdrant, authentication, persistent databases and advanced drawing assessment stay deferred.
