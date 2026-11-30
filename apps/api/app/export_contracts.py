"""Export/check canonical M0 health and M1 whiteboard contracts."""

import argparse
import json

from app.config import REPO_ROOT
from app.schemas.board import BoardDocument, command_adapter
from app.schemas.health import HealthResponse
from app.schemas.speech import SynthesisRequest, SynthesizedSpeech
from app.schemas.teaching import (
    Interrupt,
    LessonUpdate,
    Prefetch,
    Resume,
    SegmentPlan,
    SessionView,
    TeachingContext,
    TurnView,
)
from app.schemas.timeline import DrawingTimeline
from app.schemas.visual_actions import visual_actions_adapter
from app.schemas.voice import Transcription


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    schemas = {
        "health.v1": HealthResponse.model_json_schema(),
        "drawing-command.v1": command_adapter.json_schema(),
        "board-document.v1": BoardDocument.model_json_schema(),
        "session.v1": SessionView.model_json_schema(),
        "turn.v1": TurnView.model_json_schema(),
        "segment-plan.v1": SegmentPlan.model_json_schema(),
        "teaching-context.v1": TeachingContext.model_json_schema(),
        "visual-actions.v1": visual_actions_adapter.json_schema(),
        "voice.v1": Transcription.model_json_schema(),
        "synthesis-request.v1": SynthesisRequest.model_json_schema(),
        "synthesis.v1": SynthesizedSpeech.model_json_schema(),
        "timeline.v1": DrawingTimeline.model_json_schema(),
        "lesson-update.v1": LessonUpdate.model_json_schema(),
        "prefetch.v1": Prefetch.model_json_schema(),
        "interrupt.v1": Interrupt.model_json_schema(),
        "resume.v1": Resume.model_json_schema(),
    }
    for name, schema in schemas.items():
        target = REPO_ROOT / "contracts" / f"{name}.schema.json"
        content = json.dumps(schema, indent=2, sort_keys=True) + "\n"
        if args.check:
            if not target.exists() or target.read_text(encoding="utf-8") != content:
                raise SystemExit(f"{name} contract drift; run python -m app.export_contracts")
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content, encoding="utf-8")
    print("All JSON Schemas match Pydantic." if args.check else "Exported JSON Schemas.")


if __name__ == "__main__":
    main()
