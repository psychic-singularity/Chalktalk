export type MetricStage =
  | "stt"
  | "llm"
  | "tts"
  | "generation"
  | "first_audio"
  | "step_gap"
  | "sync_error"
  | "question_http"
  | "delivery_http"
  | "prefetch_http";
export type MetricOutcome = "ok" | "error" | "cancelled";
export type MetricSample = {
  stage: MetricStage;
  durationMs: number;
  outcome: MetricOutcome;
};

/** Per-session, memory-only numeric telemetry. Never retains lesson text, audio or keys. */
export class PipelineMetrics {
  private samples: MetricSample[] = [];
  private listeners = new Set<() => void>();
  private turnStarted?: number;
  private first = false;
  private endedAt?: number;
  private played = new Set<string>();
  private epoch = 0;
  constructor(private readonly now = () => performance.now()) {}
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  snapshot = () => this.samples;
  record(
    stage: MetricStage,
    durationMs: number,
    outcome: MetricOutcome = "ok",
  ) {
    if (!Number.isFinite(durationMs) || durationMs < 0) return;
    this.samples = [
      ...this.samples.slice(-255),
      { stage, durationMs, outcome },
    ];
    this.listeners.forEach((listener) => listener());
  }
  reset() {
    this.epoch++;
    this.samples = [];
    this.turnStarted = this.endedAt = undefined;
    this.played.clear();
    this.first = false;
    this.listeners.forEach((listener) => listener());
  }
  beginTurn() {
    this.turnStarted = this.now();
    this.first = false;
    this.endedAt = undefined;
    this.played.clear();
  }
  audioStarted(id: string) {
    if (this.played.has(id)) return;
    this.played.add(id);
    const now = this.now();
    if (!this.first && this.turnStarted !== undefined) {
      this.first = true;
      this.record("first_audio", now - this.turnStarted);
    }
    if (this.endedAt !== undefined) {
      this.record("step_gap", now - this.endedAt);
      this.endedAt = undefined;
    }
  }
  audioEnded() {
    this.endedAt = this.now();
  }
  stop() {
    this.endedAt = undefined;
  }
  async measure<T>(
    stage: MetricStage,
    operation: () => Promise<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    const start = this.now(),
      epoch = this.epoch;
    try {
      const value = await operation();
      if (epoch === this.epoch)
        this.record(
          stage,
          this.now() - start,
          signal?.aborted ? "cancelled" : "ok",
        );
      return value;
    } catch (error) {
      if (epoch === this.epoch)
        this.record(
          stage,
          this.now() - start,
          signal?.aborted ? "cancelled" : "error",
        );
      throw error;
    }
  }
}

export function summarizeMetrics(samples: MetricSample[]) {
  const stages = [...new Set(samples.map((sample) => sample.stage))];
  return stages.map((stage) => {
    const entries = samples.filter((sample) => sample.stage === stage);
    const values = entries
      .filter((sample) => sample.outcome === "ok")
      .map((sample) => sample.durationMs)
      .sort((a, b) => a - b);
    const percentile = (fraction: number) =>
      values[Math.max(0, Math.ceil(values.length * fraction) - 1)] ?? null;
    return {
      stage,
      count: values.length,
      failures: entries.filter((e) => e.outcome === "error").length,
      cancelled: entries.filter((e) => e.outcome === "cancelled").length,
      p50: percentile(0.5),
      p95: percentile(0.95),
    };
  });
}
