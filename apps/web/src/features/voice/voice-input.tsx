"use client";

import { useEffect, useRef, useState } from "react";
import { VoiceRecorder, type VoiceLanguage, type VoiceState } from "./recorder";
import type { PipelineMetrics } from "./metrics";

export function VoiceInput({
  language,
  disabled,
  onTranscript,
  metrics,
  onCaptureStart,
  onCapturedQuestion,
  onCaptureEnd,
}: {
  language: VoiceLanguage;
  disabled: boolean;
  onTranscript: (text: string) => void;
  metrics?: PipelineMetrics;
  onCaptureStart?: () => Promise<boolean>;
  onCapturedQuestion?: (text: string, contextual: boolean) => Promise<void>;
  onCaptureEnd?: (failed?: boolean) => void;
}) {
  const [state, setState] = useState<VoiceState>("idle");
  const [error, setError] = useState<string>();
  const [transcript, setTranscript] = useState("");
  const captureEpoch = useRef(0);
  const gate = useRef<Promise<{ contextual: boolean; error?: string }>>(
    Promise.resolve({ contextual: false }),
  );
  const callbacks = useRef({
    onTranscript,
    onCaptureStart,
    onCapturedQuestion,
    onCaptureEnd,
  });
  useEffect(() => {
    callbacks.current = {
      onTranscript,
      onCaptureStart,
      onCapturedQuestion,
      onCaptureEnd,
    };
  });
  const [recorder] = useState(
    // VoiceRecorder only stores callbacks; they read refs later, from capture events.
    // eslint-disable-next-line react-hooks/refs
    () =>
      new VoiceRecorder(
        (next, message) => {
          setState(next);
          setError(message);
          if (next === "error") callbacks.current.onCaptureEnd?.(true);
        },
        async (text) => {
          const epoch = captureEpoch.current,
            captured = gate.current;
          setTranscript(text);
          callbacks.current.onTranscript(text);
          const result = await captured;
          if (epoch !== captureEpoch.current) return;
          if (result.error) {
            setError(result.error);
            callbacks.current.onCaptureEnd?.(true);
            return;
          }
          callbacks.current.onCaptureEnd?.();
          try {
            await callbacks.current.onCapturedQuestion?.(
              text,
              result.contextual,
            );
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "Question could not be sent.",
            );
          }
        },
        metrics,
      ),
  );
  const cancel = () => {
    captureEpoch.current++;
    recorder.cancel();
    callbacks.current.onCaptureEnd?.();
  };
  const start = () => {
    if (["requesting", "recording"].includes(recorder.state)) return;
    captureEpoch.current++;
    recorder.cancel(false);
    gate.current = (
      callbacks.current.onCaptureStart?.() ?? Promise.resolve(false)
    ).then(
      (contextual) => ({ contextual }),
      (error) => ({
        contextual: false,
        error:
          error instanceof Error
            ? error.message
            : "Could not reconcile interruption.",
      }),
    );
    void recorder.start(language);
  };
  useEffect(
    () => () => {
      captureEpoch.current++;
      recorder.cancel(false);
    },
    [recorder],
  );
  useEffect(() => {
    const cancel = () => {
      captureEpoch.current++;
      recorder.cancel();
      callbacks.current.onCaptureEnd?.();
    };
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
        seconds maximum). During teaching, pressing stops the tutor immediately;
        the recognized interruption is sent after the board is reconciled.
        Otherwise, review the editable question and press Ask. Text input is
        always available.
      </p>
      <button
        type="button"
        className="rounded bg-emerald-800 px-4 py-3 text-white disabled:opacity-50 touch-none"
        disabled={disabled}
        aria-label="Hold to talk"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start();
        }}
        onPointerUp={() => recorder.stop()}
        onPointerCancel={cancel}
        onLostPointerCapture={() => recorder.stop()}
        onKeyDown={(event) => {
          if ([" ", "Enter"].includes(event.key)) {
            event.preventDefault();
            if (!event.repeat) start();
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
            else start();
          }
        }}
      >
        {state === "recording"
          ? "Recording… release to transcribe"
          : "Hold to talk"}
      </button>
      {["requesting", "recording", "processing"].includes(state) && (
        <button type="button" className="ml-3 underline" onClick={cancel}>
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
