# Visual teaching evaluation

Latest continuation evidence is summarized in the authoritative handoff in [PROGRESS.md](../PROGRESS.md). D31 recorded complete Nemotron BFS/DFS visual traversals and valid renderer snapshots, but incorrect generated narration. A fresh local Settings read now selects `google/gemma-4-31b-it` without `:free`; current model compatibility/quality remains unverified. Historical fixture/model results below are not current full-suite or Gemma acceptance claims. Current M3 testing also exposed array placement and learner-description failures; targeted fixes have mocked evidence, with live recovery pending.

This M2.1 refinement keeps one selected teaching planner (OpenRouter by default after user-authorized D25; optional explicit Gemini), the existing session/delivery API and the existing drawing protocol. It adds explicit visual intent, delivered prerequisite coverage, short-label checks and actionable feedback for the existing one-repair budget. No fine-tuning, multi-agent orchestration or audio scheduling is involved.

## OpenRouter follow-up, 2026-11-29

The selected live model is `nvidia/nemotron-3.5-lightning`. Initial live requests exposed incomplete output and missing/mismatched cues. Its adapter now disables optional reasoning, requires cue/intent fields in the generation schema and supplies a tested complete format example. A subsequent opt-in English binary-search first-segment test passed, and a separate browser Ask/delivery rendered one validated SVG object. These are bounded integration checks, not an eight-case live evaluation or measured multilingual quality gain. The existing single-repair and publication validators remain enforced.

BFS follow-up (D26): repeated live attempts exposed creation/completion errors and inconsistent cue duplication. The OpenRouter adapter now compiles one explicit model-authored visual reason into spoken narration and a batch cue, using the same canonical validators afterward. The selected model is routed through Fireworks without upstream fallback. Two final fresh browser sessions delivered 12 and 1 SVG objects; one subsequent generation hit HTTP 429. An earlier continuation also failed duplicate-visual validation. These are initial integration checks, not complete BFS, multilingual or learner-outcome acceptance. See PROGRESS for regression counts and remaining work.

D27 integration follow-up: known rejection categories now distinguish source/evidence/revision errors, with safe field paths and bounded repairs. Models no longer generate optional revision assertions. Explicit model/upstream/reasoning settings preserve defaults and do not downgrade validation. Final Nemotron browser verification delivered three steps and then exhausted repair on a duplicate visual; no complete BFS turn passed. A comparison-only Gemma 4 31B free request returned HTTP 404, so it supplies no quality/compatibility score. These failures are recorded in PROGRESS and are not counted as acceptance. The next comparison must verify endpoint eligibility before evaluating full turns.

D28 replaces model-owned renderer identity with generic keyed teaching actions. Five authored multi-step cases (graph, workflow, geometry, plot, traversal) compile to shared canonical output and pass Python/TypeScript reducer, layout and SVG/KaTeX checks. Deterministic BFS/DFS traces come from supplied graph data, not question names. Live turns now complete with repeated object reuse (four-step service and three-step browser examples), but the service example did not select the grounded traversal action. These are state/contract integration results, not a broad educational-quality score. Next evaluation must inspect computation-action selection and conceptual explanations in all three languages. See docs/teaching-actions.md and current PROGRESS.

## What changed and why

The review found three concrete gaps. Published fixture segments had valid drawing cues but no explicit spoken-purpose span tying each visual batch to its explanation. The gradient analogy's axis caption exceeded the proposed 12-word teaching-label limit. Gemini's repair attempt received only generic validation feedback, and context carried unrelated terminology plus a two-equation example batch.

The prompt now asks for prerequisite-first teaching, a conversational reason before each visual batch, one worked derivation step at a time and a highlight/update of an existing object when it already represents the idea. It includes a right-triangle narration/purpose/cue example and preserves English terminology within Hindi/Hinglish explanations. Context now selects topic-specific terminology and one command syntax example.

Optional `SegmentPlan.teaching` contains `conceptId`, `prerequisiteConceptIds` and `visualPurpose`. The purpose must be an exact, nonblank narration span. Model-generated visual segments must supply both this intent and narration cues; missing triggers cause feedback/repair rather than being silently invented. Legacy M2 envelopes remain readable, and authored fixtures/local reference actions explicitly supply their own intent/cues. Every cue must cover operations once, match actual narration and occur in spoken order.

`introducedConceptIds` records **delivered tutor coverage**, not student understanding. Queued segments do not advance it. Small authored sequences cover binary search, Pythagoras, TCP growth, gradient descent and binary trees; `teachingFocus` supplies the next declared idea and its prerequisites. For other topics, the model plans the sequence and declared prerequisites must already have been delivered. This validates declared dependencies, not whether every prerequisite is pedagogically sufficient or actually explained correctly.

Teaching-specific validation rejects duplicated kind/label/role creations, paragraph-sized labels (over 90 Unicode code points, 12 words or two lines), equations over 160 code points and obvious speech markup. The standalone M1 renderer/command limits are unchanged. Output still passes the existing Pydantic/reducer checks for supported actions, bounds, IDs/revisions, ownership and sources. Repair feedback contains a bounded code/path/hint, never the raw validation input or provider output; one feedback-guided regeneration is allowed, then the turn fails safely.

## Dataset and actual comparison

The original authored dataset is [teaching-questions.json](../fixtures/evaluation/teaching-questions.json). Eight cases cover English/Hinglish binary search, English/Hindi Pythagoras, TCP congestion control, a Hinglish gradient analogy, a Hindi misconception counterexample and a contextual diagram follow-up. Each includes expected action stages, retained technical terms and a separate human-review checklist.

The runner exercises actual session generation, projected/committed board handling and text-delivery acknowledgement. It scores expected visual stages, exact purpose spans, cue coverage/matching, object reuse, brief labels, technical-term presence and obvious speech markup. It is a deterministic content/contract check, not an LLM judge or a learner-outcome benchmark.

Baseline was captured **before these edits**, using the new criteria against the existing authored fixture generator. Results are [teaching-baseline.json](../fixtures/evaluation/teaching-baseline.json). Refined results are [teaching-refined.json](../fixtures/evaluation/teaching-refined.json), tagged `visual-coherence-1`.

| Automated criterion                       | Baseline cases passing | Refined cases passing |
| ----------------------------------------- | ---------------------- | --------------------- |
| Explicit narrated visual-purpose coverage | 0/8                    | 8/8                   |
| Brief board labels                        | 7/8                    | 8/8                   |
| Expected incremental visual stages        | 8/8                    | 8/8                   |
| Cue matching/coverage                     | 8/8                    | 8/8                   |
| Existing-object reuse checks              | 8/8                    | 8/8                   |
| Technical-term presence                   | 8/8                    | 8/8                   |
| Speech-markup check                       | 8/8                    | 8/8                   |
| All automated criteria together           | 0/8                    | 8/8                   |

The baseline zero is specifically an absence of the newly required explicit purpose links; it does **not** mean the previous lessons were conceptually wrong. Some already contained implicit explanations. Refined fixture narration now says why the array, triangle, equation, graph update, highlight or counterexample is useful; the long caption was shortened. Existing sequence/reuse checks remain passing.

Mocked Gemini tests additionally inject missing/mismatched triggers, nonexistent IDs, unsupported/destructive actions, duplicate visuals, paragraphs, skipped/unintroduced prerequisites and speech markup. They verify specific repair feedback, successful second-attempt validation, no premature board commits and failure after the second invalid attempt. These demonstrate repair mechanics, not that a real model will reliably repair every failure.

## Running the evaluation

From `apps/api` in PowerShell:

```powershell
.\.venv\Scripts\python.exe -m app.evaluate_teaching
.\.venv\Scripts\python.exe -m pytest tests/test_teaching_quality.py -q
```

The default evaluation uses labeled authored fixtures and no credentials. To evaluate actual Gemini generations after configuring server-only GEMINI_API_KEY/GEMINI_MODEL in the ignored root `.env`:

```powershell
.\.venv\Scripts\python.exe -m app.evaluate_teaching --mode live
```

This explicitly invokes paid/provider generation for the eight safe questions. `--output PATH` optionally saves only criteria/failure summaries, not full model/student payloads; use an ignored local path for live runs. Status/validation failures count as failures, with no silent fixture fallback. A live run never overwrites the committed baseline/refined fixture reports unless explicitly directed there.

Both Gemini settings were absent during this task. **No live comparison was run.** The full schema/account compatibility and actual prompt improvement rate remain unknown. Before accepting live teaching, run this same dataset and manually inspect the human-review criteria, conceptual/numerical accuracy, omitted prerequisites, why each visual helps, diagram readability, Hindi/Hinglish naturalness and terminology. Exact phrase matching does not prove semantic relevance; declared concept IDs do not prove explanation quality. No speech synthesis, pronunciation, media alignment, latency/cost or learner comprehension claim follows from these results.

## D30 interaction regressions (2026-11-30)

The authored interaction dataset is [interaction-questions.json](../fixtures/evaluation/interaction-questions.json). It separates automated controller properties from human representation/conceptual review. Mocked OpenRouter tests cover breadth-first/depth-first questions, scheduling and triangle labels. They test answer linkage, delivery-only evidence, one repair for missing assessments/repeated checks, stable diagrams and rejection of consumed check IDs. These synthetic mock responses are not model quality evidence.

Browser regressions measure actual Start/Visit/Queue glyph bounds against SVG clip rectangles, assert layout containment, and inspect the classroom's automatic answer request. Wrapping-height checks alone initially passed while actual font ascent clipped the top of letters; padding and contained label bounds fixed the measured browser failure.

Run offline checks from apps/api:

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\python.exe -m app.export_contracts --check
.\.venv\Scripts\python.exe -m app.evaluate_teaching --mode fixture
```

Run the optional live answer smoke from apps/api:

```powershell
$env:RUN_OPENROUTER_INTERACTION_SMOKE="1"
.\.venv\Scripts\python.exe -m pytest -q -p no:cacheprovider tests/test_teaching_progression.py -k optional_live
Remove-Item Env:RUN_OPENROUTER_INTERACTION_SMOKE
```

This smoke explicitly seeds an authored graph/check, then calls the configured real OpenRouter model for the student answer. It passes after the schema was corrected to require learnerUpdate at the root. Before that correction, both attempts omitted it; constraining an optional property's value did not require its presence. This is one live answer integration result, not a fully generated lesson score.

Separate fully generated BFS/DFS conversations exposed redundant setup, incorrect key/connection declarations, absent checks/completion mistakes and narration that lagged the computed step. Guards, prompts, namespaced new keys and prospective traversal facts address specific mechanisms, but no complete generated conversation passed the final acceptance gate. Multilingual conceptual accuracy, paraphrased check repetition and arbitrary glyph widths remain unverified. Do not equate offline pass counts or the seeded live answer smoke with broad live lesson quality.
