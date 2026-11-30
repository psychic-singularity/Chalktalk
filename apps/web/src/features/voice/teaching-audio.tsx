"use client";

import { useEffect, useState } from "react";
import { useStore } from "zustand";
import type { createSessionStore } from "@/features/session/store";
import { LessonAudio, type AudioView } from "./lesson-audio";

export function TeachingAudio({
  store,
}: {
  store: ReturnType<typeof createSessionStore>;
}) {
  const session = useStore(store);
  const [view, setView] = useState<AudioView>({
    state: "idle",
    running: false,
  });
  const [lesson] = useState(() => new LessonAudio(store, setView));
  useEffect(() => {
    const dispose = lesson.connect();
    const stop = () => lesson.stop();
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      dispose();
    };
  }, [lesson]);
  const next = session.turn?.segments.find(
    (item) => item.index === session.turn!.acknowledgedIndex + 1,
  );
  const locked = session.busy || !!session.retry;
  return (
    <section
      aria-label="Tutor audio"
      className="space-y-2 rounded-xl border p-4"
    >
      <p className="text-sm">
        Live ElevenLabs tutor audio. Each whole whiteboard step appears after
        its narration ends; precise drawing synchronization is pending.
        Text-only delivery remains available.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={!next || locked || view.running}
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
          onClick={() => lesson.stop()}
        >
          Stop audio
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
      <p role="status">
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
