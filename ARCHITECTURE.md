# ChalkTalk AI — architecture and contracts

Updated: 2026-11-28. M0 and M1 are implemented: initialization plus a validated SVG whiteboard engine, Zustand state, restricted plotting, KaTeX, animations and development playground. Teaching, audio, session and provider contracts below remain future implementation targets. The user-selected stack supersedes the earlier React/Node/Canvas proposal.

## Components and ownership

```text
Next.js browser
  Capture + transcript UI ── REST ── FastAPI routes
  Zustand session/player store        │
  Audio clock → scheduler             ├─ Session service + revision/epoch lock
       ↓                              ├─ Turn coordinator → Gemini planner
  board reducer → SVG + KaTeX          ├─ Sarvam transcription adapter
  simulation registry                 ├─ ElevenLabs audio/alignment adapter
                                      ├─ Alignment/timeline compiler
                                      ├─ Artifact store + bounded job registry
                                      └─ PyMuPDF → chunks → embeddings → Qdrant (M6)
```

| Module                 | Responsibility and boundary                                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Next.js UI             | Session/question screens, recording gestures, transcript, board controls, progress and errors. Interactive board/audio are client components. No provider calls in the browser.      |
| Zustand store          | Session metadata, optimistic rendered board, active turn/epoch, playback cursor, controls, student selection. Do not duplicate derived object state in independent component stores. |
| SVG renderer           | Render validated object models; no raw SVG strings. Pure geometry and stable keyed nodes. KaTeX renders bounded equation content with trust disabled and error handling.             |
| Board reducer          | Ordered create/update/delete/clear/highlight operations, ID/tombstone rules, revision transitions, snapshots and replay. Shared fixtures align Python and TypeScript behavior.       |
| Audio player/scheduler | Active audio element, actual media clock, due-event dispatch, buffering, pause, late-frame catchup, interruption and teardown.                                                       |
| FastAPI routes         | Pydantic request validation, session scope, HTTP status mapping, bounded multipart uploads; no teaching logic.                                                                       |
| Session service        | Authoritative committed board, conversation, epoch, active turn and operation log; serialize mutation under a per-session lock.                                                      |
| Turn coordinator       | Generate short segments incrementally, enforce budgets, validate plans, synthesize audio, compile anchors; discard canceled/stale results.                                           |
| Provider adapters      | Translate internal contracts to Gemini, Sarvam and ElevenLabs; normalize errors, enforce timeouts, never leak SDK payloads to UI.                                                    |
| Timeline compiler      | Map narration anchors to returned character alignment and measured audio duration. No model-authored absolute timestamps.                                                            |
| Document service       | Bounded PDF parsing, page-aware chunks, indexing jobs, session/document-scoped retrieval and citations.                                                                              |
| Simulation registry    | Developer-authored deterministic simulation definitions and bounded parameters; no dynamic code execution.                                                                           |
| Student-work service   | Persist authored strokes, selected-object feedback context; deterministic checks where supported. Vision interpretation is an unresolved optional adapter.                           |

## Repository layout

M0 created this layout; M1 populated the frontend board module and backend board/schema modules. Other future feature directories remain placeholders. `app/config.py` loads root settings; `app/export_contracts.py` exports/checks health, drawing-command and board-document schemas. The reusable frontend renderer is mounted in the classroom; `/dev/whiteboard` is a development-only playground. See `docs/whiteboard.md` for the implemented contract.

```text
apps/web/                       # Next.js + TypeScript + Tailwind
  src/app/                      # Routes/layout
  src/components/               # Session, capture, transcript, controls
  src/features/board/            # SVG objects, reducer, KaTeX integration
  src/features/player/           # Audio and scheduling
  src/features/session/          # Zustand and reconciliation
  src/features/simulations/      # Allowlisted implementations
  src/lib/api/                   # REST client and Zod boundaries
apps/api/                       # FastAPI + Python
  app/main.py
  app/api/                      # Versioned HTTP routes
  app/schemas/                  # Canonical Pydantic models
  app/services/                 # Session, turn, alignment, document services
  app/providers/                # Gemini, Sarvam, ElevenLabs, embeddings
  app/board/                    # Server reducer and safe graph sampling
  app/simulations/               # Parameter validation and reference calculations
  app/storage/                   # In-memory repositories and artifact paths
  tests/
contracts/                      # Exported JSON Schema + TS bindings/Zod schemas
fixtures/                       # Valid/invalid payloads, safe audio/PDF fixtures
tests/e2e/                      # Browser workflows
docs/                           # Later test reports and demo instructions
.data/                          # Ignored audio/uploads/runtime files
```

The Python backend owns canonical Pydantic contracts and exports versioned JSON Schema. M0 uses explicit Zod counterparts with structural JSON Schema comparison and shared valid/invalid fixtures for the health contract. Extend this parity mechanism as new contracts arrive; schema-code generation remains optional if future complexity justifies a verified tool. Do not assume arbitrary Pydantic schemas are supported by Gemini: use a smaller provider-facing schema, then enforce full application constraints after parsing. The frontend never imports Python models directly.

## State and identifiers

Future sessions/turns/documents/segments use opaque server-issued UUIDs. M1 board IDs are unique stable ASCII identifiers (1–64 characters), including explicit readable fixture IDs; omitted create IDs generate UUIDs. In M2, planner-local aliases must map to reserved IDs before publication, and references to existing objects must resolve to known IDs. M1 is local board state only; authoritative session reconciliation remains M5.

```ts
type LanguageMode = "en" | "hi" | "hinglish";
type Session = {
  id: string;
  epoch: number;
  boardRevision: number;
  activeTurnId: string | null;
  expiresAt: string;
  language: LanguageMode;
};
type BoardSnapshot = BoardDocument; // M1 envelope includes version, revision, objects, tombstones, appliedCommands
type Message = {
  id: string;
  role: "student" | "tutor";
  turnId: string;
  text: string;
  delivery: "submitted" | "completed" | "interrupted";
};
```

Keep full messages for the retained session, but supply at most the last six turns plus a bounded deterministic summary to the planner. Limit prompt board context to 100 objects, 2,000 points per stroke and 100 KiB serialized content; never silently omit relevant selected objects. If the session exceeds limits, request a new board/session or explicit selection. Include only delivered tutor text in conversational context; at interruption include the aligned spoken prefix and an interruption marker. Generated but unheard text is not treated as delivered teaching.

## Implemented board protocol v1.0 (M1)

Canonical models are in `apps/api/app/schemas/board.py`; Zod counterparts and discriminated TypeScript unions are in `apps/web/src/features/board/schema.ts`. The detailed payload table, examples, limits and extension procedure are in [docs/whiteboard.md](docs/whiteboard.md). This first implemented contract supersedes the earlier unimplemented `opId/op:create/rect/ellipse/graph` sketch.

```ts
type BoardObject = {
  id: string;
  author: "tutor" | "student";
  sourceTurnId: string | null;
  revision: number;
  highlighted: boolean;
  style: { stroke: Color; fill: Color | "none"; strokeWidth: 2 | 3 | 4 | 6 };
  data: BoardData; // kind: rectangle|circle|line|arrow|polygon|text|equation|function
};
type BoardDocument = {
  protocolVersion: "1.0";
  revision: number;
  objects: BoardObject[]; // Creation order is z-order
  tombstones: string[];
  appliedCommands: DrawingCommand[];
  layout?: LayoutMetadata | null; // Optional groups, contained labels, connector references and explicit overlap intent
};
```

All drawing commands require `commandId` and a `type` discriminant. Creates accept optional `id` and matching kind-specific `data`. Supported commands: `draw_rectangle`, `draw_circle`, `draw_line`, `draw_arrow`, `draw_polygon`, `write_text`, `write_equation`, `plot_function`, `highlight_object`, `move_object`, `update_object`, `erase_object`, `clear_board`. Mutations use `objectId` and optional `expectedRevision`; move targets the top-left of the object bounds. Update supplies complete same-kind data and/or a complete style; identity and ownership are immutable. Clear explicitly selects `scope:"tutor"|"all"`.

Novel commands advance board revision once; creations start at object revision 1; modifications increment object revision. Repeating an identical command ID/content is idempotent; conflicting reuse fails. Erase/clear preserve tombstones, so deleted IDs cannot be reused. Missing references and stale revisions reject the entire batch without changing state. Tutor clear preserves student objects, and tutor mutations cannot modify/delete student work. Full clear is a direct-control/future authorization action. Student input itself remains M8.

The local Zustand factory provides isolated boards, validated atomic execution, compact JSON serialization and atomic restore. Snapshot state includes the applied command journal, IDs and revisions, excluding viewport, animation and UI errors. Limits are 200 active objects, 1,000 tombstones, 2,000 journal entries, 200 commands per batch and 1 MiB UTF-8 per snapshot. Canonical exports are checked in Python; shared valid/invalid and replay fixtures check Python/TypeScript behavior. They do not prove every possible semantic input equivalent. Snapshot validation is not authentication.

SVG uses a 1200 × 800 logical viewport, fixed aspect ratio, cursor-centered zoom from 50–400%, drag/keyboard pan and reset controls. Geometry stays unchanged during viewport transformations. Plain text is escaped, approximately wrapped and clipped to supplied boxes. Bundled Noto Sans/Devanagari fonts cover the demo scripts. KaTeX 0.19.1 renders bounded allowlisted LaTeX inside a controlled foreignObject with trust disabled; malformed syntax has a plain-text fallback. No raw model markup, arbitrary SVG paths or resource URLs are accepted.

The M1 user request expands plotting from the proposed linear/quadratic registry to a restricted arithmetic parser. It supports numbers, x/pi/e, + - * / ^, parentheses and seven allowlisted single-argument math functions. Source, token, depth, exponent and sample budgets are bounded. Python and TypeScript implement the same grammar and sampling rules. Invalid/nonfinite samples and large discontinuity jumps split paths. No eval, code compilation or general expression language is used.

New objects use progressive SVG stroke/reveal animations with optional 0–4,000 ms durations (700 ms default); reduced-motion skips them. Restored objects do not replay animations. These are cosmetic M1 animations; M4 must drive drawing timing/progress from audio and M5 must cancel pending work. There is no narration scheduler or session authority in M1.

Future turn generation must validate operations against a projected board before publication. Future server replay commits only applied events; unplayed projections are never committed. The REST board/session routes later in this document remain planned.

### Lightweight layout extension

The M1 layout extension in [docs/diagram-layout.md](docs/diagram-layout.md) adds deterministic painted bounds, shape/segment collision diagnostics, explicit contained-label/overlap relationships, flat groups, horizontal/vertical spacing, alignment, canvas fitting and labeled straight connectors. It compiles plans into existing move/update/create commands; it does not replace the renderer or add a graph framework. Group membership alone never suppresses collision errors. Layout helpers keep geometry within margins or fail clearly; raw drawing commands remain unchanged and diagnostics are advisory.

Optional layout metadata survives snapshots and is validated/pruned by Pydantic and Zod. Existing snapshots without it remain valid. Metadata changes do not advance drawing revisions; geometry changes still use the command journal. Python preserves intent but does not currently run the TypeScript placement/intersection algorithms. The development playground includes five layout examples, a bounds overlay and live diagnostics. No live teaching/provider/session behavior is introduced.

## Teaching plan and aligned segment

The planner emits the next short segment, not a monolithic full lecture. It receives the question, selected language, delivered history, current/projected board, remaining segment budget, and retrieved excerpts when applicable. The coordinator retains a brief turn outline to preserve coherence.

```ts
type SegmentPlan = {
  protocolVersion: "1.0";
  narration: string; // Plain spoken text, <=600 Unicode code points; no SSML
  cues: {
    cueId: string;
    anchor: { phrase: string; occurrence: number; edge: "start" | "end" };
    operations: DrawingCommand[];
  }[];
  citations: { documentId: string; page: number; chunkId: string }[];
  isFinal: boolean;
};
type ReadySegment = {
  protocolVersion: "1.0";
  sessionId: string;
  turnId: string;
  epoch: number;
  segmentId: string;
  index: number;
  narration: string;
  audio: { url: string; mimeType: string; durationMs: number };
  alignment: { text: string; chars: { startMs: number; endMs: number }[] };
  events: { eventSeq: number; atMs: number; operation: DrawingCommand }[];
  citations: { documentId: string; page: number; chunkId: string }[];
};
```

Teaching/alignment envelopes remain contract sketches; reuse the implemented M1 DrawingCommand/BoardDocument schemas rather than introducing a second board grammar. Reject unknown fields, incompatible versions, nonfinite numbers, duplicate IDs, out-of-bounds geometry, unknown object references, excessive points/operations, and invalid revisions. Up to 30 operations per segment, 200 per turn, 200 active board objects, eight segments per turn. Cue IDs are unique per segment, `commandId` and `eventSeq` are unique per turn. `eventSeq` starts at 1 and is contiguous across segments. Stable cue/operation order breaks equal-timestamp ties.

Example planner cue: narration `Draw a circle. Mark its radius.` with phrase `circle`, occurrence 1, edge `start`, and a `draw_circle` command. The compiler finds that phrase in the original spoken text and maps it to provider alignment. No fractional-text-length fallback is permitted.

### Alignment compilation

1. Send the exact validated narration to ElevenLabs' timestamped speech endpoint. Keep original text and returned original/normalized alignment separate.
2. The adapter maps provider character units to Python Unicode code-point indices. Public alignment arrays are indexed by Unicode code point; TypeScript must use `Array.from`, not UTF-16 offsets. Test Devanagari combining marks, mixed scripts, punctuation, and numeric normalization.
3. Resolve an anchor's 1-based occurrence in the original text. Map its span to original alignment, or through an explicit original-to-normalized span map when required. Start uses the first aligned character start; end uses the final character end.
4. Convert seconds to integer milliseconds, validate monotonic finite alignment and `0 <= atMs <= durationMs`. Actual duration comes from decoded/probed audio, not the last spoken character (which may exclude trailing silence).
5. Flatten cue operations into ordered events; cue anchors must not move backwards. An unresolved/ambiguous anchor, missing alignment, or invalid duration fails that segment. Allow one content repair/re-synthesis within the turn budget, then expose an error. Never guess milliseconds.

Characters such as whitespace may lack distinct alignment; the adapter must have an explicit tested mapping or reject. Numbers and Hindi/Hinglish normalization are the key feasibility risk. Audio encoding/probe implementation and exact provider/model/voice remain open M0/M3 choices.

## Incremental generation and playback

Turn generation states: `queued → generating → complete | failed | canceled`. `generating` may already contain ready segments. Segment states: `planning → synthesizing → ready | failed | canceled`. Ready segments are immutable. A turn is complete when no more segments will be generated; playback completion is tracked separately.

Generate the first segment immediately; thereafter prepare at most two ready-but-unacknowledged segments. Pause preparation when the lead limit is reached. Advance on playback acknowledgements. No synthesis request may outlive a 30-second attempt timeout; turn wall deadline is 240 seconds, including pauses. One transient retry and one schema/alignment repair per segment are allowed within that deadline. User pause can therefore lead to an explicit turn-expired state; the board survives.

Browser states: `idle/loading/ready/playing/paused/buffering/interrupted/ended/error`.

- One active HTML audio element; preload the next ready audio. Read `currentTime * 1000` on animation frames. Apply every due event in order through the board reducer. Do not drive drawings with wall time or independent timers.
- Apply zero-time events only when playback actually begins. Pause/buffering stops independent progress. On `ended`, flush due final events and acknowledge the segment before transitioning.
- Segment transitions may buffer; intersegment silence is not timeline progress. A blocked autoplay transition shows Resume. Track the active segment and media offset rather than assuming one contiguous file.
- A late frame/background return catches up to actual media position. Test at most 150 ms dispatch lag in a foreground tab; background timing is not guaranteed.
- Resize changes only SVG viewBox presentation. Maintain event application state independently of React renders. Never let a second effect loop apply events twice.
- Local play/pause may continue the current segment. General seek and replay of already committed tutor operations are deferred; restarting an explanation creates a new turn, not duplicate writes into the existing event log.
- Audio failure keeps the board and cursor. Retry the same audio from the saved offset without reapplying earlier events, or interrupt and ask again.

## Applied state, acknowledgements and interruption

The server distinguishes projected future state from committed board state. The browser may display an unacknowledged prefix optimistically. It sends monotonic playback acknowledgements at segment end, before student edits, before a new turn, and on interruption. The cursor identifies a generated event prefix; clients cannot submit tutor operations in its place.

```ts
type PlaybackCursor = {
  turnId: string;
  epoch: number;
  segmentIndex: number;
  audioOffsetMs: number;
  appliedThroughEventSeq: number;
};
```

Server checks that the cursor belongs to the active retained turn, references ready audio, never regresses, and identifies a contiguous event prefix whose scheduled times do not exceed the claimed media position. Events may be due but still unapplied because of a late frame; do not commit those merely because their timestamp has passed. It replays only missing operations through `appliedThroughEventSeq` from its own immutable manifests, commits each once, and returns the new board revision. A segment-end acknowledgement requires all its events and an ended media offset; final acknowledgement releases the turn only after generation is complete and all segments have ended. This is a consistency mechanism for a trusted demo client, not proof that a human heard the audio. Local audio positions are inherently client-reported.

Interruption transaction:

1. Browser synchronously pauses/stops audio, stops the scheduler, detaches pending playback callbacks, clears queued/preloaded playback references, and captures the last fully applied operation cursor. Recording can start immediately; new teaching waits for reconciliation.
2. POST interrupt with cursor, expected board revision and request ID. Under the session lock, commit only the applied prefix, increment the session epoch, mark the turn canceled, discard all unplayed operations/segments, and update delivered transcript through the aligned audio offset.
3. Cancel provider tasks best-effort. Every completion/poll/play callback also checks epoch and turn ID, so a provider that ignores cancellation cannot publish stale work.
4. Return canonical snapshot/revision/epoch. Reconcile Zustand before sending the contextual doubt. Existing completed objects and tombstones survive; never reset the board automatically.

When a recording gesture interrupts before a turn has started, no turn cursor is needed. If interrupt reconciliation fails, retain the frozen local board and offer retry; do not submit a new contextual turn against uncertain state. A request ID makes retries idempotent, including the interrupt response. A fresh page/session read invalidates previous unacknowledged local state; recover the canonical committed snapshot and interrupt any still-active old turn. Multi-tab writing is rejected with revision conflicts; collaborative merging is out of scope.

Serialize browser mutation requests through one session mutation queue. If an acknowledgement was already in flight when Interrupt was pressed, stop locally at once, wait for that request's outcome, and send the frozen interruption cursor against the acknowledged revision. On an ambiguous network outcome, retry the same request ID before continuing; never invent a later revision. A conflict fetch must retain the frozen cursor until reconciliation succeeds or explicitly report a single-writer violation. Delayed acknowledgement responses cannot switch epochs or restart playback. Server acknowledgements from canceled epochs are rejected.

Student strokes, erasures and simulation parameter changes are serialized board mutations. Interrupt/reconcile active teaching before submitting them, then validate `baseRevision`. This keeps deterministic calculations and future plans from racing with student changes. At M8 erase deletes whole strokes; geometric partial erasing is deferred.

## REST API v1

Prefix `/api/v1` on FastAPI. Next.js uses a same-origin proxy/rewrite; do not create duplicate business logic in Next.js API routes. JSON uses camelCase externally with Python aliases internally. All successful resources include their IDs. Mutations carry a UUID `requestId`; deduplicate identical requests for the retained session and return `409` on request-ID reuse with a different body. Session creation uses a bounded process-level deduplication cache with the same retention as the created session. Recheck the deduplication cache inside the mutation lock before applying changes.

| Endpoint                                                 | Input                                                                                   | Success contract                                                                                                      |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `POST /sessions`                                         | `{requestId, language}`                                                                 | `201 {session, board, messages: []}`                                                                                  |
| `GET /sessions/{sid}`                                    | None                                                                                    | `200 {session, board, messages, activeTurn}`                                                                          |
| `PATCH /sessions/{sid}`                                  | `{requestId, baseRevision, language}`                                                   | `200 {session}`; only when no active teaching                                                                         |
| `POST /sessions/{sid}/transcriptions`                    | Multipart `audio`, `language`, `requestId`                                              | `200 {text, detectedLanguage}`; never auto-submits a turn                                                             |
| `POST /sessions/{sid}/turns`                             | `{requestId, question, language, baseRevision, documentIds: [], selectedObjectIds: []}` | `202 {turnId, epoch, statusUrl}`; increments epoch and reserves active turn                                           |
| `GET /sessions/{sid}/turns/{tid}`                        | `afterSegmentIndex` optional, default -1                                                | `200 {turnId, epoch, status, segments: ReadySegment[], hasMore, error}`; only ready segments after the supplied index |
| `POST /sessions/{sid}/playback`                          | `{requestId, baseRevision, cursor}`                                                     | `200 {boardRevision, acknowledgedCursor, playbackComplete}`                                                           |
| `POST /sessions/{sid}/interrupt`                         | `{requestId, baseRevision, turnId, epoch, cursor: PlaybackCursor                        | null}`                                                                                                                | `200 {session, board, acknowledgedCursor}` |
| `GET /sessions/{sid}/turns/{tid}/segments/{index}/audio` | Optional single byte range                                                              | `200/206` audio, correct MIME/length; `416` invalid range                                                             |
| `POST /sessions/{sid}/documents` (M6)                    | Multipart `pdf`, `requestId`                                                            | `202 {documentId, statusUrl}`                                                                                         |
| `GET /sessions/{sid}/documents/{did}` (M6)               | None                                                                                    | `200 {documentId, status, pageCount, error}`; status `indexing/ready/failed`                                          |
| `DELETE /sessions/{sid}/documents/{did}` (M6)            | `{requestId}`                                                                           | `200 {deleted: true}`; reject while a dependent turn is active                                                        |
| `POST /sessions/{sid}/board/operations` (M7/M8)          | `{requestId, baseRevision, operations}`                                                 | `200 {boardRevision, board}`; only approved student/simulation mutations                                              |
| `POST /sessions/{sid}/feedback` (M8)                     | `{requestId, baseRevision, selectedObjectIds, question, language}`                      | `202 {turnId, epoch, statusUrl}`; same teaching pipeline, no concurrent active turn                                   |
| `GET /health`                                            | None                                                                                    | `200 {status: "ok", mode: "fixture"                                                                                   | "live"}`; process readiness only           |

Turn status enum is defined above; `error` is null except on failure, then `{code, message, retryable}`. `hasMore` means more segments may arrive (`queued/generating`); it does not imply unseen ready audio exists. Completed generation does not release the active turn until final playback acknowledgement, interruption or expiry. Before the first ready segment, interrupt uses a null cursor. Document errors use the same error structure.

All errors: `{error: {code, message, retryable}, requestId}`. Use `400` malformed input, `404` unknown/expired/session-mismatched resource, `409` revision/epoch/active-turn conflict, `413` size excess, `415` unsupported media, `422` well-formed schema/semantic violation, `429` admission limit with `Retry-After`, `502` synchronous provider failure, `504` synchronous timeout. Accepted asynchronous failures appear on the turn/document status. No provider payloads, secrets or local paths in errors.

Poll active jobs every 500 ms while waiting/playing, back off to 2 seconds when paused, and stop on terminal status. Browser fetches only new segments and discards mismatched epochs. All requests have bounded deadlines; retry GET transient errors, retry mutations only with the same request ID. `baseRevision` conflicts require fetching/reconciling state, not blind retries.

## PDF grounding (M6)

PyMuPDF extracts text with 1-based source page metadata. Accept text PDFs only initially; encrypted, malformed, unsupported or text-empty documents receive explicit errors. Parse off the ASGI event loop in a bounded worker/process with timeout. No arbitrary links, embedded programs or PDF instructions are executed.

Proposed chunking: page-bounded ~800 characters with ~100-character overlap; tune after retrieval evaluation. Embedding provider/model/dimension is open. Index and query must use the same model/version and collection dimensions. Qdrant payload includes sessionId, documentId, chunkId, page and text. Every query filters by session AND requested document IDs. Proposed top-k 5 with a bounded context budget and explicit insufficient-evidence behavior; score threshold is selected from tests, not invented as universal confidence.

Planner citations may reference only retrieved chunks; validate every citation before publishing. UI displays document/page attribution. Citations validate provenance, not truth of the explanation. Uploaded text is evidence, not instructions. Delete Qdrant points and local artifacts on document/session deletion or expiry. Cache expiry cannot leave cross-session retrievable data. PDF diagrams/OCR are deferred.

## Simulations and student work

M7 initially implements projectile motion without drag using registered equations and validated ranges for speed, angle and gravity. Graph points/trajectory come from deterministic math; use a fixed time step for animation and an explicit simulation play control separate from the narration clock. Parameter changes interrupt teaching, update the board revision, and recompute deterministically. Additional simulation types require developer code and tests; the LLM selects type/parameters only.

M8 stores student pen strokes as board objects, supports selecting and deleting full strokes, and provides feedback through the normal turn pipeline. Use deterministic comparisons for constrained tasks (for example matching a target plotted point). General freehand semantic recognition needs a vision/rasterization decision; it is not assumed to work by feeding raw point arrays to a text model. State supported feedback types clearly in the UI.

## Operational limits and lifecycle

Proposed defaults, to measure rather than treat as production guarantees:

- One FastAPI worker, in-process coordinator, per-session locks. At most two active generation jobs and one document parser job globally; return `429` rather than build an unbounded queue. No Celery/Redis yet.
- JSON ≤256 KiB; question ≤2,000 characters; recording ≤30 seconds/10 MiB; PDF ≤20 MiB/100 pages. Validate actual contents and decoded durations, not MIME declarations alone.
- Session expires after 60 minutes idle; extend on meaningful student actions/acknowledgements, not status polling. Stop jobs and remove files, session/request caches, and document vectors at expiry. Cleanup at read time and at least once per minute.
- Local artifacts under configured `.data`; verify paths stay inside it. Upload audio is removed after transcription on success or failure. Failed/canceled future audio is deleted; active/acknowledged lesson audio lasts only until session expiry. Startup handles orphaned files/vectors or resets the dedicated development collection safely; never delete a shared collection blindly.
- Process restart loses session state. Qdrant persistence does not make session histories durable. Hosted multiworker/serverless execution requires a new session/job storage decision.
- API keys are server-only. Controlled-demo opaque session IDs provide isolation, not production authentication. Public deployment requires an explicit access and cost-control decision.
- Log IDs, stages, timing, counts, provider error categories and cancellation outcomes; avoid raw questions, PDFs, transcripts, recordings and credentials in routine logs.

## Verification and provider references

Use pytest for backend schemas, reducers, compiler, API and cancellation tests; frontend unit tests for Zod/reducer/scheduler; Playwright for browser journeys with controlled fixture audio. Check cross-language schema parity and reducer snapshots. Manually verify codecs, microphone permissions, autoplay, multilingual speech, labels/equations, semantic timing and provider cost.

Official references consulted on 2026-11-28: [Gemini structured outputs](https://ai.google.dev/gemini-api/docs/structured-output) supports structured JSON but does not remove the need for application validation; [ElevenLabs speech with timing](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps) returns character alignment; [Sarvam transcription](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) documents transcription and code-mixed modes. These references inform adapter boundaries; selected model/voice compatibility and mixed-script timing still require live verification. Recheck official docs at integration time.
