"use client";

import { useSyncExternalStore } from "react";
import {
  PipelineMetrics,
  summarizeMetrics,
  type MetricSample,
} from "./metrics";

const EMPTY: MetricSample[] = [];
const labels = {
  stt: "Speech recognition",
  llm: "LLM request",
  tts: "Voice preparation",
  generation: "Validated segment generation",
  first_audio: "Question to first audio",
  step_gap: "Gap between steps",
  sync_error: "Drawing dispatch error",
  question_http: "Question request",
  delivery_http: "Step acknowledgement",
  prefetch_http: "Prepare-next request",
};
export function PlaybackMetrics({ metrics }: { metrics: PipelineMetrics }) {
  const samples = useSyncExternalStore(
    metrics.subscribe,
    metrics.snapshot,
    () => EMPTY,
  );
  return (
    <details className="rounded-xl border p-4 text-sm">
      <summary>Playback timing measurements</summary>
      <p>
        Rolling, in-memory measurements in milliseconds. Provider request times
        include validation and bounded repair; drawing error uses media time.
      </p>
      <table className="mt-3 w-full text-left">
        <thead>
          <tr>
            <th>Stage</th>
            <th>Samples</th>
            <th>P50</th>
            <th>P95</th>
            <th>Failed / cancelled</th>
          </tr>
        </thead>
        <tbody>
          {summarizeMetrics(samples).map((row) => (
            <tr key={row.stage}>
              <td>{labels[row.stage]}</td>
              <td>{row.count}</td>
              <td>{row.p50?.toFixed(1) ?? "—"}</td>
              <td>{row.p95?.toFixed(1) ?? "—"}</td>
              <td>
                {row.failures} / {row.cancelled}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!samples.length && <p>No measurements yet.</p>}
    </details>
  );
}
