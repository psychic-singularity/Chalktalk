"""Publish only authored benchmark numeric results; never audio/provider/user content."""

import json
import math
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def distribution(values):
    values = sorted(values)
    if not values:
        return {"n": 0, "p50": None, "p95": None}
    return {
        "n": len(values),
        "p50": round(statistics.median(values), 3),
        "p95": round(values[math.ceil(len(values) * 0.95) - 1], 3),
        "mean": round(statistics.mean(values), 3),
        "minimum": round(values[0], 3),
        "maximum": round(values[-1], 3),
    }


def condition(label):
    data = json.loads((ROOT / f".cache/pipeline-benchmark/{label}.json").read_text())
    runs = data["results"]
    before, after = data["samplesBefore"], data["samplesAfter"]
    summary = {
        "firstAudioMs": distribution([r["firstAudioMs"] for r in runs]),
        "stepGapMs": distribution([gap for r in runs for gap in r["gapsMs"]]),
        "apiRequestsIncludingSetup": sum(r["apiRequests"] for r in runs),
        "playedClips": sum(r["clips"] for r in runs),
        "synthesisRequests": sum(r["synthesisRequests"] for r in runs),
        "maxConcurrentSynthesis": max(r["maxConcurrentSynthesis"] for r in runs),
        "generationCalls": after["llmCalls"] - before["llmCalls"],
        "generationWithArtificialDelayMs": distribution(
            after["llmMs"][len(before["llmMs"]) :]
        ),
        "mockTtsTransportMs": distribution(after["ttsMs"][len(before["ttsMs"]) :]),
    }
    assert (
        summary["playedClips"]
        == summary["synthesisRequests"]
        == summary["generationCalls"]
    )
    return {"capturedAt": data["capturedAt"], "summary": summary, "runs": runs}


if __name__ == "__main__":
    output = {
        "provenance": "Authored fixture lessons; controlled generation delay250ms, TTS400ms, "
        "API wire30ms. Real Chromium silent MPEG playback. Not live provider latency or spoken "
        "accuracy. Nine runs per condition, three lessons repeated three times; P50 median, "
        "P95 nearest rank. 'before' was captured before optimization, not a production toggle.",
        "before": condition("before"),
        "after": condition("after"),
    }
    target = ROOT / "docs/pipeline-benchmark-results.json"
    target.write_text(
        json.dumps(output, indent=2, ensure_ascii=True) + "\n", encoding="utf-8"
    )
    print(
        json.dumps(
            {
                key: value["summary"]
                for key, value in output.items()
                if key != "provenance"
            },
            indent=2,
        )
    )
