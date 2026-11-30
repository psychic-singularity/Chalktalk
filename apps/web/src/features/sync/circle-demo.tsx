"use client";

import { useEffect, useState } from "react";
import { emptyBoard } from "../board/reducer";
import { createBoardStore } from "../board/store";
import { Whiteboard } from "../board/whiteboard";
import { SpeechPlayer, synthesize, type PlaybackState } from "../voice/speech";
import { circlePlan, timingFixturePlan } from "./circle-fixture";
import { BoardTimelineExecutor } from "./executor";
import type { SyncMeasurement } from "./scheduler";
import { syntheticCircleSpeech } from "./synthetic-circle";

export function CircleSyncDemo() {
  const [board] = useState(createBoardStore);
  const [view, setView] = useState<{ state: PlaybackState; error?: string }>({
    state: "idle",
  });
  const [mode, setMode] = useState<"live" | "synthetic">("live");
  const [seekTime, setSeekTime] = useState("0");
  const [measurements, setMeasurements] = useState<SyncMeasurement[]>([]);
  const [player] = useState(
    () =>
      new SpeechPlayer(
        (state, error) => setView({ state, error }),
        (item, signal) =>
          item.id.startsWith("synthetic")
            ? Promise.resolve(syntheticCircleSpeech())
            : synthesize(item, signal),
      ),
  );
  useEffect(() => {
    const stop = () => player.stop();
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("pagehide", stop);
      player.stop(false);
    };
  }, [player]);

  const active = !["idle", "error"].includes(view.state);
  const errors = measurements
    .map((item) => Math.abs(item.errorMs))
    .sort((a, b) => a - b);
  const p95 = errors[Math.max(0, Math.ceil(errors.length * 0.95) - 1)] ?? 0;
  const maximum = errors.at(-1) ?? 0;

  function start() {
    player.stop(false);
    player.clearMeasurements();
    const snapshot = emptyBoard();
    board.getState().restore(JSON.stringify(snapshot));
    setMeasurements([]);
    const plan = mode === "live" ? circlePlan : timingFixturePlan;
    player.enqueue({
      id: `${mode}-circle`,
      narration: plan.narration,
      language: "en",
      segment: plan,
      board: snapshot,
      onTimeline: (timeline) =>
        new BoardTimelineExecutor(snapshot, timeline, board),
      onEnded: async () => setMeasurements([...player.measurements]),
    });
  }

  return (
    <section
      className="space-y-5"
      aria-label="Circle synchronization demonstration"
    >
      <p>
        {mode === "live"
          ? "Live ElevenLabs speech for an authored circle explanation. Drawings follow the returned character alignment. Provider errors remain visible."
          : "Silent synthetic timing fixture: no spoken narration or provider request. Twenty authored events exercise the real audio clock, including seventeen simultaneous highlights."}
      </p>
      <label className="block">
        Demonstration mode{" "}
        <select
          aria-label="Demonstration mode"
          className="rounded border p-2"
          value={mode}
          disabled={active}
          onChange={(event) => setMode(event.target.value as typeof mode)}
        >
          <option value="live">Live circle explanation</option>
          <option value="synthetic">Silent synthetic timing fixture</option>
        </select>
      </label>
      <p aria-label="Circle narration">{circlePlan.narration}</p>
      <div className="flex flex-wrap items-center gap-3">
        <button
          className="rounded border px-4 py-2"
          disabled={active}
          onClick={start}
        >
          Play circle demonstration
        </button>
        <button
          className="rounded border px-4 py-2"
          disabled={!active || view.state === "paused"}
          onClick={() => player.pause()}
        >
          Pause demonstration
        </button>
        <button
          className="rounded border px-4 py-2"
          disabled={!["paused", "blocked"].includes(view.state)}
          onClick={() => player.resume()}
        >
          Resume demonstration
        </button>
        <button
          className="rounded border px-4 py-2"
          disabled={!active}
          onClick={() => {
            setMeasurements([...player.measurements]);
            player.stop();
            board.getState().restore(JSON.stringify(emptyBoard()));
          }}
        >
          Stop demonstration
        </button>
        <label>
          Seek to seconds{" "}
          <input
            className="w-20 rounded border p-2"
            aria-label="Seek to seconds"
            type="number"
            min="0"
            max="60"
            step="0.1"
            value={seekTime}
            onChange={(event) => setSeekTime(event.target.value)}
          />
        </label>
        <button
          className="rounded border px-4 py-2"
          disabled={!active || view.state === "loading"}
          onClick={() => player.seek(Number(seekTime))}
        >
          Seek demonstration
        </button>
      </div>
      <p role="status">Demonstration {view.state}.</p>
      {view.error && <p role="alert">{view.error}</p>}
      <Whiteboard store={board} />
      <p
        aria-label="Synchronization measurements"
        data-measured-events={measurements.length}
        data-max-error-ms={maximum}
        data-p95-error-ms={p95}
      >
        Measured {measurements.length} event dispatches. Absolute media-clock
        error: P95 {p95.toFixed(1)} ms; maximum {maximum.toFixed(1)} ms.
        {measurements.length > 0 &&
          " Seeking replay is excluded from dispatch timing; synthetic results do not establish spoken-phrase accuracy."}
      </p>
    </section>
  );
}
