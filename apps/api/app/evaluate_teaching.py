"""Small reproducible evaluation through the actual session/delivery pipeline.

Fixture results are deterministic contract/content checks, not live-model or human quality scores.
Live evaluation is explicitly selected and uses only the authored dataset; reports omit raw output.
"""

import argparse
import asyncio
import json
import re
from pathlib import Path
from uuid import uuid4

from app.config import REPO_ROOT, Settings
from app.providers.teaching import PROMPT_VERSION
from app.schemas.teaching import CreateSession, Delivery, Question
from app.services.teaching import TeachingService

DATASET = REPO_ROOT / "fixtures/evaluation/teaching-questions.json"


def score_trace(case, trace):
    failures = []
    narrations = " ".join(step["segment"]["narration"] for step in trace).casefold()
    for term in case["terms"]:
        if term.casefold() not in narrations:
            failures.append({"criterion": "technical_terms", "detail": term})
    actual_stages = []
    for index, step in enumerate(trace):
        segment, before = step["segment"], step["before"]
        ops = segment["operations"]
        actual_stages.append({op["type"] for op in ops})
        if ops:
            purpose = (segment.get("teaching") or {}).get("visualPurpose", "")
            if not purpose.strip() or purpose not in segment["narration"]:
                failures.append({"criterion": "explicit_visual_purpose", "segment": index})
            indices = [i for cue in segment["cues"] for i in cue["operationIndices"]]
            if indices != list(range(len(ops))) or any(
                segment["narration"].count(c["phrase"]) < c.get("occurrence", 1)
                for c in segment["cues"]
            ):
                failures.append({"criterion": "matching_triggers", "segment": index})
        existing = {
            (
                o["data"]["kind"],
                (o.get("semantic") or {}).get("label"),
                (o.get("semantic") or {}).get("role"),
            )
            for o in before["objects"]
        }
        for op in ops:
            data = op.get("data") or {}
            semantic = op.get("semantic") or {}
            if (
                op.get("id")
                and (data.get("kind"), semantic.get("label"), semantic.get("role")) in existing
            ):
                failures.append({"criterion": "reuse_instead_of_duplicate", "segment": index})
            if data.get("kind") == "text" and (
                len(data["text"]) > 90 or len(data["text"].split()) > 12
            ):
                failures.append({"criterion": "brief_board_labels", "segment": index})
        if re.search(
            (
                "```|\\\\(?:frac|sqrt|begin)\\b|\\$[^$]+\\$|(?m:^\\s*(?:#{1,6}\\s|[-*]\\s|\\d+\\.\\s))"
            ),
            segment["narration"],
        ):
            failures.append({"criterion": "speech_not_markup", "segment": index})
    if len(actual_stages) != len(case["visualStages"]) or any(
        expected not in actual
        for expected, actual in zip(case["visualStages"], actual_stages, strict=False)
    ):
        failures.append({"criterion": "incremental_prerequisite_visual_stages"})
    return failures


async def evaluate(mode="fixture", settings=None):
    data = json.loads(DATASET.read_text(encoding="utf-8"))
    service = TeachingService(settings or Settings(app_mode=mode))
    results = []
    try:
        for case in data["cases"]:
            session = await service.create(
                CreateSession(requestId=str(uuid4()), language=case["language"])
            )
            record = service.get(session["id"])
            trace, error = [], None
            for question in case["questions"]:
                turn_view = await service.question(
                    record.id,
                    Question(
                        requestId=str(uuid4()),
                        baseRevision=record.board["revision"],
                        question=question,
                    ),
                )
                turn = record.turns[turn_view["turnId"]]
                for index in range(8):
                    # The coordinator owns its timeout and one-segment lead.
                    await asyncio.gather(*list(service.tasks))
                    if turn["status"] == "failed" or len(turn["segments"]) <= index:
                        error = (turn.get("error") or {}).get("code", "missing_segment")
                        break
                    segment = turn["segments"][index]
                    trace.append({"segment": segment, "before": record.board})
                    await service.deliver(
                        record.id,
                        Delivery(
                            requestId=str(uuid4()),
                            baseRevision=record.board["revision"],
                            turnId=turn["id"],
                            epoch=turn["epoch"],
                            segmentIndex=index,
                        ),
                    )
                    if segment["isFinal"]:
                        break
                if error:
                    break
            failures = score_trace(case, trace)
            if error:
                failures.append({"criterion": "validated_generation", "detail": error})
            results.append(
                {
                    "id": case["id"],
                    "segments": len(trace),
                    "passed": not failures,
                    "failures": failures,
                    "humanReview": case["review"],
                }
            )
    finally:
        await service.close()
    return {
        "datasetVersion": data["version"],
        "mode": mode,
        "promptVersion": PROMPT_VERSION,
        "generator": "authored_fixture" if mode == "fixture" else service.planner.name + " (live)",
        "scope": "Automated checks only; conceptual correctness/naturalness require human review.",
        "passed": sum(result["passed"] for result in results),
        "total": len(results),
        "cases": results,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["fixture", "live"], default="fixture")
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    settings = Settings(app_mode=args.mode)
    if args.mode == "live":
        if settings.teaching_provider == "openrouter" and not settings.openrouter_api_key:
            raise SystemExit("Live evaluation needs server-only OPENROUTER_API_KEY.")
        if settings.teaching_provider == "gemini" and (
            not settings.gemini_api_key or not settings.gemini_model
        ):
            raise SystemExit("Gemini evaluation needs server-only GEMINI_API_KEY and GEMINI_MODEL.")
    report = asyncio.run(evaluate(args.mode, settings))
    content = json.dumps(report, ensure_ascii=False, indent=2) + "\n"
    if args.output:
        args.output.write_text(content, encoding="utf-8")
    print(content)


if __name__ == "__main__":
    main()
