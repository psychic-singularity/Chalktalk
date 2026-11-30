"use client";

import { useEffect, useState } from "react";
import { VoiceRecorder, type VoiceLanguage, type VoiceState } from "./recorder";
import type { PipelineMetrics } from "./metrics";

export function VoiceInput({
  language,
  disabled,
  onTranscript,
  metrics,
}: {
  language: VoiceLanguage;
  disabled: boolean;
  onTranscript: (text: string) => void;
  metrics?: PipelineMetrics;
}) {
  const [state, setState] = useState<VoiceState>("idle");
  const [error, setError] = useState<string>();
  const [transcript, setTranscript] = useState("");
  const [recorder] = useState(
    () =>
      new VoiceRecorder(
        (next, message) => {
          setState(next);
          setError(message);
        },
        (text) => {
          setTranscript(text);
          onTranscript(text);
        },
        metrics,
      ),
  );
  useEffect(() => () => recorder.cancel(false), [recorder]);
  useEffect(() => {
    const cancel = () => recorder.cancel();
    const visibility = () => {
      if (document.hidden) cancel();
    };
    window.addEventListener("blur", cancel);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("blur", cancel);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [recorder]);
  return (
    <section
      aria-label="Voice input"
      className="space-y-2 rounded-xl border p-4"
    >
      <p className="text-sm">
        Live Sarvam speech recognition · hold to talk, release to transcribe (25
        seconds maximum). Audio is sent to Sarvam. Review the editable question,
        then press Ask. Text input is always available.
      </p>
      <button
        type="button"
        className="rounded bg-emerald-800 px-4 py-3 text-white disabled:opacity-50 touch-none"
        disabled={disabled || state === "processing"}
        aria-label="Hold to talk"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          void recorder.start(language);
        }}
        onPointerUp={() => recorder.stop()}
        onPointerCancel={() => recorder.cancel()}
        onLostPointerCapture={() => recorder.stop()}
        onKeyDown={(event) => {
          if ([" ", "Enter"].includes(event.key)) {
            event.preventDefault();
            if (!event.repeat) void recorder.start(language);
          }
        }}
        onKeyUp={(event) => {
          if ([" ", "Enter"].includes(event.key)) {
            event.preventDefault();
            recorder.stop();
          }
        }}
        onClick={(event) => {
          // Assistive technology can activate the button without pointer/key events.
          if (event.detail === 0) {
            if (["recording", "requesting"].includes(recorder.state))
              recorder.stop();
            else void recorder.start(language);
          }
        }}
      >
        {state === "recording"
          ? "Recording… release to transcribe"
          : "Hold to talk"}
      </button>
      {["requesting", "recording", "processing"].includes(state) && (
        <button
          type="button"
          className="ml-3 underline"
          onClick={() => recorder.cancel()}
        >
          Cancel voice input
        </button>
      )}
      <p role="status">
        {state === "requesting"
          ? "Waiting for microphone permission…"
          : state === "recording"
            ? "Recording…"
            : state === "processing"
              ? "Processing speech…"
              : "Ready for voice or text input."}
      </p>
      {error && <p role="alert">{error}</p>}
      {transcript && (
        <p aria-label="Recognized transcript">
          <strong>Recognized:</strong> {transcript}
        </p>
      )}
    </section>
  );
}
