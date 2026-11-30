export const SESSION_STATES = [
  "IDLE",
  "LISTENING",
  "THINKING",
  "TEACHING",
  "INTERRUPTED",
  "ERROR",
  "COMPLETED",
] as const;
export type SessionState = (typeof SESSION_STATES)[number];
export type SessionEvent =
  "listen" | "think" | "teach" | "interrupt" | "fail" | "complete" | "reset";
const destinations: Record<SessionEvent, SessionState> = {
  listen: "LISTENING",
  think: "THINKING",
  teach: "TEACHING",
  interrupt: "INTERRUPTED",
  fail: "ERROR",
  complete: "COMPLETED",
  reset: "IDLE",
};
/** Explicit local/device transitions; canonical history/lesson remain server-owned. */
export function transition(
  state: SessionState,
  event: SessionEvent,
): SessionState {
  if (event === "teach" && !["THINKING", "TEACHING"].includes(state))
    throw new Error("Playback requires an active thinking/teaching turn");
  return destinations[event];
}

export type InterruptionCursor = {
  segmentIndex: number;
  playbackId: string;
  audioPositionSeconds: number;
  appliedOperationCount: number;
};
export type PlaybackSnapshot = {
  cursor: InterruptionCursor | null;
  completedActionIds: string[];
  pendingActionIds: string[];
};
export interface PlaybackController {
  interrupt(): InterruptionCursor | null;
  snapshot(): PlaybackSnapshot;
  stop(): void;
}
