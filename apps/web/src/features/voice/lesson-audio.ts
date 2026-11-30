import type { createSessionStore } from "@/features/session/store";
import { SpeechPlayer, type PlaybackState } from "./speech";

export type AudioView = {
  state: PlaybackState;
  running: boolean;
  error?: string;
};

/** Consume only the server's next ready segment, acknowledging only whole played segments. */
export class LessonAudio {
  private running = false;
  private scope?: string;
  private submitted = new Set<string>();
  private expiry?: ReturnType<typeof setTimeout>;
  readonly player: SpeechPlayer;

  constructor(
    private readonly store: ReturnType<typeof createSessionStore>,
    private readonly update: (view: AudioView) => void,
    createPlayer = (update: (state: PlaybackState, error?: string) => void) =>
      new SpeechPlayer(update),
  ) {
    this.player = createPlayer((state, error) => {
      if (state === "error") this.running = false;
      this.update({ state, running: this.running, error });
    });
  }

  connect() {
    const unsubscribe = this.store.subscribe(this.drive);
    this.drive();
    return () => {
      unsubscribe();
      clearTimeout(this.expiry);
      this.running = false;
      this.player.stop(false);
    };
  }

  start() {
    this.player.stop(false);
    this.submitted.clear();
    this.running = true;
    const state = this.store.getState();
    this.scope = `${state.session?.id}:${state.turn?.turnId}:${state.turn?.epoch}`;
    this.drive();
  }

  stop() {
    this.running = false;
    this.submitted.clear();
    this.player.stop();
  }

  private drive = () => {
    const state = this.store.getState();
    clearTimeout(this.expiry);
    if (state.session) {
      const remaining = Date.parse(state.session.expiresAt) - Date.now();
      if (remaining <= 0) {
        this.stop();
        return;
      }
      this.expiry = setTimeout(() => this.stop(), remaining);
    }
    if (!this.running || state.busy) return;
    if (
      this.scope !==
      `${state.session?.id}:${state.turn?.turnId}:${state.turn?.epoch}`
    ) {
      this.stop();
      return;
    }
    if (
      !state.session?.activeTurnId ||
      !state.turn ||
      state.turn.status === "failed" ||
      state.retry
    ) {
      this.stop();
      return;
    }
    const turn = state.turn;
    const segment = turn.segments.find(
      (item) => item.index === turn.acknowledgedIndex + 1,
    );
    if (!segment || this.submitted.has(segment.segmentId)) return;
    this.submitted.add(segment.segmentId);
    this.player.enqueue({
      id: segment.segmentId,
      narration: segment.narration,
      language: state.session.language,
      onEnded: async () => {
        const current = this.store.getState();
        if (
          current.turn?.turnId !== turn.turnId ||
          current.turn?.epoch !== turn.epoch ||
          current.session?.id !== state.session?.id
        )
          throw new Error("Session changed");
        await current.deliver();
        if (this.store.getState().error) throw new Error("Delivery failed");
      },
    });
  };
}
