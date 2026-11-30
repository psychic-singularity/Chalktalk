// The stage clock using the browser's native timing primitives.

export interface ClockControl {
  readonly fps: number;
  readonly frame: number;
  now(): number;
  step(frames?: number): Promise<void>;
  advance(milliseconds: number): Promise<void>;
  settle(): Promise<void>;
  requestLayoutFrame(callback: FrameRequestCallback): number;
  cancelLayoutFrame(id: number): void;
  readonly layoutPending: boolean;
  flushLayout(): Promise<void>;
}

type Host = { __stageshow?: { clock?: ClockControl } };

export const clock = {
  now: (): number => performance.now(),
  raf: (fn: FrameRequestCallback): number => requestAnimationFrame(fn),
  cancelRaf: (id: number): void => cancelAnimationFrame(id),
  layoutRaf: (fn: FrameRequestCallback): number =>
    clock.recording?.requestLayoutFrame(fn) ?? requestAnimationFrame(fn),
  cancelLayoutRaf: (id: number): void => {
    const recording = clock.recording;
    if (recording) recording.cancelLayoutFrame(id);
    else cancelAnimationFrame(id);
  },
  timeout: (fn: () => void, ms: number): number => window.setTimeout(fn, ms),
  clearTimeout: (id: number): void => window.clearTimeout(id),
  get recording(): ClockControl | null {
    return typeof window === "undefined"
      ? null
      : ((window as unknown as Host).__stageshow?.clock ?? null);
  },
};
