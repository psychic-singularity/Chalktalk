import { isCreateCommand, type BoardDocument } from "../board/schema";
import type { BoardStoreApi } from "../board/store";
import { applyCommand } from "../board/reducer";
import { exceedsMediaEndpoint } from "./timing";
import {
  validateTimeline,
  type DrawingTimeline,
  type TimelineSink,
} from "./timeline";

/** Snapshot/reducer execution is independent of media, frames and React. */
export class BoardTimelineExecutor implements TimelineSink {
  private timeline: DrawingTimeline;
  private document: BoardDocument;
  private cursor = 0;
  private disposed = false;
  private time = -1;
  constructor(
    private readonly snapshot: BoardDocument,
    timeline: DrawingTimeline,
    private readonly store: BoardStoreApi,
  ) {
    this.timeline = validateTimeline(timeline, snapshot);
    this.document = snapshot;
  }
  advance(time: number) {
    if (this.disposed) return;
    if (!Number.isFinite(time) || time < 0)
      throw new Error("Invalid media time");
    if (time < this.time) {
      this.seek(time);
      return;
    }
    this.time = time;
    while (
      this.cursor < this.timeline.events.length &&
      this.timeline.events[this.cursor].startTimeSeconds <= time
    ) {
      this.document = applyCommand(
        this.document,
        this.timeline.events[this.cursor++].command,
      ).document;
    }
    const progress: Record<string, number> = {};
    for (const event of this.timeline.events.slice(0, this.cursor)) {
      if (event.objectId !== null && isCreateCommand(event.command))
        progress[event.objectId] =
          event.durationSeconds === 0
            ? 1
            : Math.min(
                1,
                Math.max(
                  0,
                  (time - event.startTimeSeconds) / event.durationSeconds,
                ),
              );
    }
    this.store.setState({
      document: this.document,
      animations: {},
      progress,
      error: null,
    });
  }
  seek(time: number) {
    if (this.disposed) return;
    this.cursor = 0;
    this.document = this.snapshot;
    this.time = -1;
    this.advance(time);
  }
  finish(time: number) {
    if (exceedsMediaEndpoint(this.timeline.durationSeconds, time))
      throw new Error("Audio ended before the drawing timeline");
    // At ended only, settle the bounded rounding tail, including end-edge events.
    this.advance(Math.max(time, this.timeline.durationSeconds));
  }
  dispose() {
    this.disposed = true;
  }
  interrupt(time: number) {
    this.advance(time);
    // Operations are atomic. Finish started strokes; never apply future commands.
    this.store.setState({
      progress: Object.fromEntries(
        Object.keys(this.store.getState().progress).map((id) => [id, 1]),
      ),
      animations: {},
    });
    this.dispose();
  }
}
