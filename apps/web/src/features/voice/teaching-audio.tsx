"use client";

import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { createSessionStore } from "@/features/session/store";
import { LessonAudio, type AudioView } from "./lesson-audio";

export function TeachingAudio({
  store,
  autoStart = false,
}: {
  store: ReturnType<typeof createSessionStore>;
  autoStart?: boolean;
}) {
  const session = useStore(store);
  const [view, setView] = useState<AudioView>({
    state: "idle",
    running: false,
  });
  const [lesson] = useState(() => new LessonAudio(store, setView));
  const [seekSeconds, setSeekSeconds] = useState("0");
  const started = useRef(false);
  useEffect(() => {
    const dispose = lesson.connect();
    const stop = () => lesson.stop();
    window.addEventListener("pagehide", stop);
    return () => {
      started.current = false;
      window.removeEventListener("pagehide", stop);
      dispose();
    };
  }, [lesson]);
  useEffect(() => {
    if (
      autoStart &&
      session.turn &&
      !session.busy &&
      !session.capturing &&
      !started.current
    ) {
      started.current = true;
      lesson.start();
    }
  }, [autoStart, session.turn, session.busy, session.capturing, lesson]);
  const next = session.turn?.segments.find(
    (item) => item.index === session.turn!.acknowledgedIndex + 1,
  );
  const locked = session.busy || !!session.retry;
  const canResumePending =
    !!session.session?.activeTurnId &&
    session.turn?.status === "generating" &&
    session.turn.acknowledgedIndex >= 0;
  return (
    <section
      aria-label="Tutor audio"
      className="tutor-audio"
      data-playback-state={view.state}
    >
      <p className="sr-only">
        Live ElevenLabs tutor audio. Drawings follow aligned spoken phrases. Use
        the microphone to ask a doubt, or Stop audio and Resume lesson to
        continue later. Completed drawings are kept. Text teaching remains
        available.
      </p>
      <div className="audio-buttons">
        <button
          type="button"
          disabled={(!next && !canResumePending) || locked || view.running}
          className="rounded border px-4 py-2 disabled:opacity-50"
          onClick={() => lesson.start()}
        >
          Play lesson audio
        </button>
        <button
          type="button"
          disabled={
            !view.running ||
            !["loading", "playing", "waiting"].includes(view.state)
          }
          className="rounded border px-4 py-2 disabled:opacity-50"
          onClick={() => lesson.player.pause()}
        >
          Pause audio
        </button>
        <button
          type="button"
          disabled={
            !view.running || !["paused", "blocked"].includes(view.state)
          }
          className="rounded border px-4 py-2 disabled:opacity-50"
          onClick={() => lesson.player.resume()}
        >
          Resume audio
        </button>
        <button
          type="button"
          disabled={!view.running}
          className="rounded border px-4 py-2 disabled:opacity-50"
          onClick={() =>
            void store
              .getState()
              .interrupt()
              .catch(() => {})
          }
        >
          Stop audio
        </button>
        <label>
          Seek within segment (seconds){" "}
          <input
            aria-label="Seek within segment (seconds)"
            type="number"
            min="0"
            max="60"
            step="0.1"
            className="w-20 rounded border p-2"
            value={seekSeconds}
            onChange={(event) => setSeekSeconds(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="rounded border px-4 py-2"
          disabled={!view.running || ["loading", "error"].includes(view.state)}
          onClick={() => lesson.player.seek(Number(seekSeconds))}
        >
          Seek audio
        </button>
        {next && session.session?.activeTurnId && (
          <button
            type="button"
            className="rounded border px-4 py-2"
            disabled={locked || view.running}
            onClick={() => void session.deliver()}
          >
            Show next segment
          </button>
        )}
      </div>
      {view.running && session.session?.captionsEnabled && next && (
        <p aria-label="Current narration">{next.narration}</p>
      )}
      <p role="status" className="playback-status">
        {view.state === "loading"
          ? "Preparing tutor audio…"
          : view.state === "playing"
            ? "Playing tutor audio…"
            : view.state === "paused"
              ? "Tutor audio paused."
              : view.state === "blocked"
                ? "Playback needs permission."
                : view.running
                  ? "Waiting for next teaching step…"
                  : "Tutor audio stopped."}
      </p>
      {view.error && <p role="alert">{view.error}</p>}
    </section>
  );
}
