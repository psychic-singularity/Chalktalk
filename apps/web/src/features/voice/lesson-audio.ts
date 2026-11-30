import type { createSessionStore } from "@/features/session/store";
import { SpeechPlayer, type PlaybackState } from "./speech";
import { segmentPlanSchema } from "../session/schema";
import { BoardTimelineExecutor } from "../sync/executor";
import { executeCommands, canonical } from "../board/reducer";
import { boardDocumentSchema } from "../board/schema";

export type AudioView = {
  state: PlaybackState;
  running: boolean;
  error?: string;
};

/** One playing segment plus one prepared successor; delivery remains strictly ordered. */
export class LessonAudio {
  private running = false;
  private owner?: { sid: string; tid: string; epoch: number };
  private submitted = new Set<string>();
  private expiry?: ReturnType<typeof setTimeout>;
  private startedIndex = -1;
  private requested = new Set<number>();
  private generation?: AbortController;
  private prefetchFrom?: number;
  private continuationVersion = 0;
  private pauseRequested = false;
  private resumedSegment?: string;
  readonly player: SpeechPlayer;

  constructor(
    private readonly store: ReturnType<typeof createSessionStore>,
    private readonly update: (view: AudioView) => void,
    createPlayer = (notify: (state: PlaybackState, error?: string) => void) =>
      new SpeechPlayer(notify, undefined, undefined, store.getState().metrics),
  ) {
    this.player = createPlayer((state, error) => {
      if (state === "paused" || state === "error") this.continuationVersion++;
      if (state === "paused") this.pauseRequested = true;
      if (state === "playing") this.pauseRequested = false;
      this.store.getState().reportPlayback(state);
      if (state === "error") {
        this.running = false;
        this.cancelPreparation();
      }
      this.update({ state, running: this.running, error });
    });
  }
  connect() {
    const unregister = this.store.getState().registerPlayback({
      interrupt: () => {
        this.continuationVersion++;
        this.running = false;
        this.submitted.clear();
        this.cancelPreparation();
        return this.player.interrupt();
      },
      snapshot: () => this.player.snapshot(),
      stop: () => this.stop(),
    });
    const unsubscribe = this.store.subscribe(this.drive);
    this.drive();
    return () => {
      this.continuationVersion++;
      unregister();
      unsubscribe();
      clearTimeout(this.expiry);
      this.running = false;
      this.cancelPreparation();
      this.player.stop(false);
    };
  }
  start() {
    if (this.running) return;
    this.continuationVersion++;
    this.cancelPreparation();
    this.player.stop(false);
    this.submitted.clear();
    this.requested.clear();
    this.startedIndex = -1;
    this.player.clearMeasurements();
    const state = this.store.getState();
    if (!state.session || !state.turn) return;
    this.running = true;
    this.owner = {
      sid: state.session.id,
      tid: state.turn.turnId,
      epoch: state.turn.epoch,
    };
    this.update({ state: "waiting", running: true });
    this.drive();
    if (
      state.turn.acknowledgedIndex >= 0 &&
      state.turn.preparingIndex === null &&
      !state.turn.segments.some(
        (segment) => segment.index === state.turn!.acknowledgedIndex + 1,
      )
    )
      this.prepareNext(state.turn.acknowledgedIndex, false);
  }
  private cancelPreparation() {
    const requestPending = this.generation !== undefined;
    this.generation?.abort();
    this.generation = undefined;
    const owner = this.owner,
      segmentIndex = this.prefetchFrom;
    this.prefetchFrom = undefined;
    if (!owner || segmentIndex === undefined) return;
    const current = this.store.getState();
    if (
      !requestPending &&
      current.session?.id === owner.sid &&
      current.turn?.turnId === owner.tid &&
      current.turn.segments.some(
        (segment) => segment.index === segmentIndex + 1,
      )
    )
      return;
    // Abort cannot retract an accepted async job. Cancel only the owned speculative job.
    void fetch(
      `/api/v1/sessions/${owner.sid}/turns/${owner.tid}/prefetch/cancel`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ epoch: owner.epoch, segmentIndex }),
        keepalive: true,
        signal: AbortSignal.timeout(5000),
      },
    ).catch(() => {});
  }
  stop(cancelContinuation = true) {
    if (cancelContinuation) this.continuationVersion++;
    this.running = false;
    this.submitted.clear();
    this.cancelPreparation();
    this.player.stop();
  }
  private prepareNext(index: number, isFinal: boolean) {
    this.startedIndex = index;
    if (!this.running || isFinal || this.requested.has(index)) return;
    this.requested.add(index);
    this.prefetchFrom = index;
    this.generation?.abort();
    this.generation = new AbortController();
    const signal = this.generation.signal;
    const generation = this.generation;
    void this.store
      .getState()
      .prefetch(index, signal)
      .catch((error) => {
        if (signal.aborted || !this.running) return;
        // Current speech remains useful. Delivery can still start normal next generation.
        this.update({
          state: this.player.state,
          running: true,
          error:
            error instanceof Error
              ? `Next step preparation delayed: ${error.message}`
              : "Next step preparation delayed.",
        });
      })
      .finally(() => {
        if (this.generation === generation) this.generation = undefined;
      });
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
    if (!this.running) return;
    if (
      this.owner?.sid !== state.session?.id ||
      this.owner?.tid !== state.turn?.turnId ||
      this.owner?.epoch !== state.turn?.epoch
    ) {
      this.stop();
      return;
    }
    if (state.busy) return;
    if (
      !state.session?.activeTurnId ||
      !state.turn ||
      state.turn.status === "failed" ||
      state.retry
    ) {
      // Natural completion releases audio without cancelling its guarded resume.
      this.stop(state.turn?.status !== "complete" || !!state.retry);
      return;
    }
    const turn = state.turn;
    if (
      turn.acknowledgedIndex >= 0 &&
      turn.preparingIndex === null &&
      !turn.segments.some(
        (segment) => segment.index === turn.acknowledgedIndex + 1,
      )
    )
      this.prepareNext(turn.acknowledgedIndex, false);
    let snapshot = state.session.board;
    for (
      let index = turn.acknowledgedIndex + 1;
      index <= Math.min(7, turn.acknowledgedIndex + 2);
      index++
    ) {
      const segment = turn.segments.find((item) => item.index === index);
      if (
        !segment ||
        (index > turn.acknowledgedIndex + 1 && this.startedIndex < index - 1)
      )
        break;
      const plan = segmentPlanSchema.parse(
        Object.fromEntries(
          Object.entries(segment).filter(
            ([key]) =>
              !["segmentId", "index", "lessonId", "turnId"].includes(key),
          ),
        ),
      );
      const base = snapshot;
      if (!this.submitted.has(segment.segmentId)) {
        const accepted = this.player.enqueue({
          id: segment.segmentId,
          narration: segment.narration,
          language: state.session.language,
          segment: plan,
          board: base,
          playbackScope: {
            sessionId: state.session.id,
            turnId: turn.turnId,
            epoch: turn.epoch,
            segmentIndex: index,
          },
          onStarted: () => this.prepareNext(index, segment.isFinal),
          onTimeline: (timeline) => {
            const current = this.store.getState();
            if (
              !current.session ||
              !current.turn ||
              current.session.id !== this.owner?.sid ||
              current.turn.turnId !== turn.turnId ||
              current.turn.epoch !== turn.epoch ||
              current.turn.acknowledgedIndex !== index - 1 ||
              canonical(current.session.board) !== canonical(base)
            )
              throw new Error(
                "Prepared audio no longer matches the current board.",
              );
            return new BoardTimelineExecutor(base, timeline, state.board);
          },
          onEnded: async () => {
            const current = this.store.getState();
            const version = this.continuationVersion;
            if (
              current.turn?.turnId !== turn.turnId ||
              current.turn?.epoch !== turn.epoch ||
              current.session?.id !== state.session?.id
            )
              throw new Error("Session changed");
            await current.deliver();
            const completed = this.store.getState();
            if (completed.error) throw new Error("Delivery failed");
            if (
              segment.isFinal &&
              !segment.check &&
              segment.continuation !== "awaiting_answer" &&
              version === this.continuationVersion &&
              !this.pauseRequested &&
              this.resumedSegment !== segment.segmentId &&
              completed.session?.id === state.session?.id &&
              completed.turn?.turnId === turn.turnId &&
              completed.turn.epoch === turn.epoch &&
              completed.turn.acknowledgedIndex === index &&
              completed.session?.resumeAvailable &&
              !completed.session.activeTurnId &&
              !completed.session.pendingCheckId &&
              !completed.capturing &&
              !completed.busy &&
              !completed.retry
            ) {
              this.resumedSegment = segment.segmentId;
              await completed.resume();
            }
          },
        });
        if (accepted) this.submitted.add(segment.segmentId);
      }
      if (!turn.segments.some((item) => item.index === index + 1)) break;
      const projected = plan.operations.length
        ? executeCommands(base, plan.operations)
        : { ok: true as const, document: base };
      if (!projected.ok) {
        this.stop();
        return;
      }
      snapshot = boardDocumentSchema.parse({
        ...projected.document,
        ...(plan.layout ? { layout: plan.layout } : {}),
      });
    }
  };
}
