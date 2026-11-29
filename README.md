# ChalkTalk AI

A voice-first, multilingual, adaptive AI teacher being built for Indian learners studying English-medium resources in a more comfortable spoken language, with synchronized SVG explanations.

**Current work: partial M2.1 text teaching.** Fixture teaching and live Nemotron visual traversals have evidence; generated narration can still contradict the traversal. The local environment currently selects Gemma 4 31B `:free`, whose compatibility and quality are unverified. Code/example defaults remain Nemotron. Read the [independent-session handoff](PROGRESS.md) for actual settings, evidence, limitations and the next task. Voice, audio synchronization, interruption reconciliation, PDF retrieval and deployment remain future work.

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

Restart both apps after editing configuration. Rebuild the production frontend if its rewrite destination changes. Invalid mode/origin configuration fails startup. CORS allows GET/POST/PATCH for configured origins without credentials. Same-origin proxy requests do not require browser CORS permission.

Never prefix credentials with `NEXT_PUBLIC_`. Fixture mode needs no secrets. For live text teaching set `APP_MODE=live`, `TEACHING_PROVIDER=openrouter`, server-only `OPENROUTER_API_KEY`, and `OPENROUTER_MODEL=nvidia/nemotron-3.5-lightning` in root `.env`. Provider/model already default to these values, so your existing key is sufficient when live mode is enabled. Restart the API after changes, then select **Start session**, type a question and click **Ask**. Click **Show next segment** to apply each validated drawing step. Missing credentials, account/credit errors and invalid generations produce visible errors without fallback. Legacy Gemini remains available only with explicit `TEACHING_PROVIDER=gemini` plus its own `GEMINI_API_KEY`/`GEMINI_MODEL`. Voice configuration arrives at M3. M6 uses session-scoped in-memory retrieval; Qdrant/embeddings are not prerequisites.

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

Follow up with “Why is sorted order important here?” after binary search, or “Highlight the curve showing congestion window” after TCP. The binary-tree example still supports “Explain the left node” and “Remove the right subtree”; Pythagoras supports “Highlight the second equation”. Ambiguous descriptions clarify. Type a spoken transcript in the same question box; no STT capability is implied. Optional Lesson topic explicitly starts a different topic; ordinary follow-ups retain the current lesson.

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

M1 adds `drawing-command.v1.schema.json` and `board-document.v1.schema.json`, generated by the same exporter. Both languages validate shared command cases and replay them against reviewed expected snapshots. Runtime refinements enforce geometry, math grammar and state constraints beyond structural JSON Schema. Teaching/audio/session envelopes remain future specifications; no board HTTP API or server session storage exists yet.

## Repository and development guide

- `apps/web`: Next.js App Router, classroom, custom SVG board, command validation/reducer/Zustand, safe math/KaTeX, dev playground and frontend tests.
- `apps/api`: FastAPI health/configuration, canonical schemas/export, Python board/math reference implementation and pytest.
- `contracts`, `fixtures`, `tests/e2e`: versioned health/board schemas, shared payloads/replay snapshots and browser tests.
- Future player/session/provider/simulation/storage folders remain reserved with `.gitkeep`; `.data` is ignored runtime space.
- Dependencies, local tool downloads, environment files, caches, audio/uploads and test artifacts are ignored. Never commit recordings, student PDFs or credentials.

Read [AGENTS.md](AGENTS.md) before changing code, then [PROJECT.md](PROJECT.md), [ARCHITECTURE.md](ARCHITECTURE.md), [ROADMAP.md](ROADMAP.md), [PROGRESS.md](PROGRESS.md) and [DECISIONS.md](DECISIONS.md). Next task is M2 live Gemini compatibility/quality verification once a model/key is configured; M3 remains unstarted. Multilingual speech alignment, audio probing, bilingual retrieval and hosting remain unresolved. Qdrant, authentication, persistent databases and advanced drawing assessment are deferred. M1 animations are cosmetic; audio timing arrives at M4. Plotting is a bounded sampler, and text layout is approximate within explicit boxes.
