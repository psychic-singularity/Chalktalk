"""Explicitly enabled, local-only rejected-plan evidence; never store request context."""

import json
import logging
from contextvars import ContextVar
from uuid import uuid4

from pydantic import ValidationError

from app.config import REPO_ROOT

commands: ContextVar[list | None] = ContextVar("diagnostic_commands", default=None)
request_trace: ContextVar[dict | None] = ContextVar("teaching_request_trace", default=None)


def trace_event(settings, event, **identities):
    """Temporary opt-in correlation; never pass narration, prompts, audio or credentials."""
    if settings.teaching_diagnostics:
        logging.getLogger(__name__).warning(
            "teaching_trace %s", json.dumps({"event": event, **identities}, sort_keys=True)
        )


def record_rejection(context, provider, attempt, stage, raw, compiled, error, secrets):
    generated = commands.get() or []
    if not generated and compiled:
        try:
            generated = json.loads(compiled).get("operations", [])
        except (ValueError, AttributeError):
            pass
    errors = (
        error.errors(include_input=False, include_context=False, include_url=False)
        if isinstance(error, ValidationError)
        else [
            {
                "loc": [getattr(error, "path", "segment")],
                "type": getattr(error, "code", type(error).__name__),
                "msg": getattr(error, "hint", str(error)),
            }
        ]
    )
    evidence = {
        "provider": provider,
        "turnId": context.get("turnId"),
        "attempt": attempt,
        "validationStage": stage,
        "rawModelOutput": raw,
        "compiledPlan": compiled,
        "compiledCommands": generated,
        "errors": errors,
    }
    excluded = [
        *secrets,
        *(
            m["text"]
            for m in context.get("messages", [])
            if m.get("id") != context.get("studentMessageId")
        ),
    ]

    def redact(value):
        if isinstance(value, dict):
            return {key: redact(item) for key, item in value.items()}
        if isinstance(value, (list, tuple)):
            return [redact(item) for item in value]
        if isinstance(value, str):
            for secret in excluded:
                if secret:
                    value = value.replace(secret, "[REDACTED]").replace(
                        json.dumps(secret, ensure_ascii=False)[1:-1], "[REDACTED]"
                    )
        return value

    serialized = json.dumps(redact(evidence), ensure_ascii=False, indent=2)
    try:
        directory = REPO_ROOT / ".cache" / "teaching-diagnostics"
        directory.mkdir(parents=True, exist_ok=True)
        with (directory / f"{uuid4()}.json").open("x", encoding="utf-8") as stream:
            stream.write(serialized + "\n")
    except OSError:
        logging.getLogger(__name__).warning("Could not write local teaching diagnostics")
