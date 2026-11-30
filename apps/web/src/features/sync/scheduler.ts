import type { DrawingTimeline, TimelineSink } from "./timeline";

export type SyncMeasurement = {
  actionId: string;
  scheduledSeconds: number;
  observedSeconds: number;
  errorMs: number;
};
export interface FrameDriver {
  request(callback: () => void): number;
  cancel(id: number): void;
}
const browserFrames: FrameDriver = {
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
};

/** Frames only sample currentTime. No elapsed wall time enters scheduling or rendering. */
export class MediaTimelineScheduler {
  readonly measurements: SyncMeasurement[] = [];
  private frame?: number;
  private disposed = false;
  private active = false;
  private cursor = 0;
  private lastTime = -1;
  private listeners: [string, EventListener][] = [];
  constructor(
    private readonly audio: HTMLAudioElement,
    private readonly timeline: DrawingTimeline,
    private readonly sink: TimelineSink,
    private readonly frames: FrameDriver = browserFrames,
    private readonly onError: (error: unknown) => void = (error) => {
      throw error;
    },
  ) {
    const on = (name: string, callback: () => void) => {
      const guarded = () => this.guard(callback);
      this.listeners.push([name, guarded]);
      audio.addEventListener(name, guarded);
    };
    on("playing", () => {
      this.active = true;
      this.sample();
      this.schedule();
    });
    for (const event of ["pause", "waiting"]) on(event, () => this.pause());
    on("timeupdate", () => {
      if (this.active && !audio.seeking) this.sample();
    });
    on("seeking", () => {
      this.cancelFrame();
    });
    on("seeked", () => {
      this.seek();
      if (this.active && !audio.paused) this.schedule();
    });
  }
  private guard(callback: () => void) {
    if (this.disposed) return;
    try {
      callback();
    } catch (error) {
      this.dispose();
      this.onError(error);
    }
  }
  private cancelFrame() {
    if (this.frame !== undefined) this.frames.cancel(this.frame);
    this.frame = undefined;
  }
  private schedule() {
    if (
      this.disposed ||
      !this.active ||
      this.frame !== undefined ||
      this.audio.seeking
    )
      return;
    this.frame = this.frames.request(() => {
      this.frame = undefined;
      if (this.disposed || !this.active) return;
      this.guard(() => {
        this.sample();
        this.schedule();
      });
    });
  }
  private sample() {
    if (this.disposed || this.audio.seeking) return;
    const time = this.audio.currentTime;
    if (!Number.isFinite(time) || time < 0)
      throw new Error("Invalid audio clock");
    if (time < this.lastTime) {
      this.seek();
      return;
    }
    this.lastTime = time;
    while (
      this.cursor < this.timeline.events.length &&
      this.timeline.events[this.cursor].startTimeSeconds <= time
    ) {
      const event = this.timeline.events[this.cursor++];
      this.measurements.push({
        actionId: event.actionId,
        scheduledSeconds: event.startTimeSeconds,
        observedSeconds: time,
        errorMs: (time - event.startTimeSeconds) * 1000,
      });
    }
    this.sink.advance(time);
  }
  seek() {
    if (this.disposed) return;
    const time = this.audio.currentTime;
    this.sink.seek(time);
    this.lastTime = time;
    this.cursor = this.timeline.events.filter(
      (e) => e.startTimeSeconds <= time,
    ).length;
  }
  finish() {
    if (this.disposed) return;
    this.sample();
    this.sink.finish(this.audio.currentTime);
    this.active = false;
    this.cancelFrame();
  }
  interrupt() {
    if (this.disposed) return;
    this.sample();
    this.sink.interrupt?.(this.audio.currentTime);
    this.dispose();
  }
  pause() {
    if (this.disposed) return;
    if (this.active) this.sample();
    this.active = false;
    this.cancelFrame();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelFrame();
    for (const [name, listener] of this.listeners)
      this.audio.removeEventListener(name, listener);
    this.listeners = [];
    this.sink.dispose();
  }
}
