import { createStore } from "zustand/vanilla";
import { z } from "zod";
import { createBoardStore } from "../board/store";
import {
  sessionSchema,
  turnSchema,
  type Session,
  type Turn,
  type Preferences,
  documentExcerptSchema,
  lessonStateSchema,
  interruptSchema,
  resumeSchema,
} from "./schema";
import { PipelineMetrics } from "../voice/metrics";
import {
  transition,
  type PlaybackController,
  type PlaybackSnapshot,
  type SessionState,
} from "./machine";
import type { PlaybackState } from "../voice/speech";

export type QuestionOptions = {
  intent?: "auto" | "question" | "answer";
  topic?: string;
  responseToMessageId?: string;
  documentContext?: z.input<typeof documentExcerptSchema>[];
};

class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function networkRequest<T>(
  path: string,
  schema: z.ZodType<T>,
  body?: unknown,
  method = "POST",
  signal?: AbortSignal,
): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    method: body ? method : "GET",
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: signal
      ? AbortSignal.any([signal, AbortSignal.timeout(15000)])
      : AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new ApiError(
      payload?.error?.message ?? `Request failed (${response.status}).`,
      response.status,
    );
  }
  return schema.parse(await response.json());
}

export function createSessionStore() {
  const board = createBoardStore();
  const metrics = new PipelineMetrics();
  const observedTimings = new Set<string>();
  let scope = 0;
  const requests = new Set<AbortController>();
  let controller: PlaybackController | undefined;
  let pendingQuestionRequestId: string | undefined;
  let interruption: Promise<void> | undefined;
  let captureFailed = false;
  async function request<T>(
    path: string,
    schema: z.ZodType<T>,
    body?: unknown,
    method = "POST",
    signal?: AbortSignal,
  ): Promise<T> {
    const epoch = scope,
      abort = new AbortController();
    requests.add(abort);
    try {
      const result = await networkRequest(
        path,
        schema,
        body,
        method,
        signal ? AbortSignal.any([signal, abort.signal]) : abort.signal,
      );
      if (epoch !== scope)
        throw new DOMException("Stale session response", "AbortError");
      return result;
    } finally {
      requests.delete(abort);
    }
  }
  const invalidate = () => {
    scope++;
    requests.forEach((request) => request.abort());
    requests.clear();
  };
  return createStore<{
    session: Session | null;
    turn: Turn | null;
    busy: boolean;
    error: string | null;
    retry: (() => Promise<void>) | null;
    start: (p: Preferences) => Promise<void>;
    ask: (question: string, options?: QuestionOptions) => Promise<void>;
    deliver: () => Promise<void>;
    preferences: (p: Preferences) => Promise<void>;
    poll: (signal: AbortSignal) => Promise<void>;
    board: typeof board;
    metrics: PipelineMetrics;
    prefetch: (index: number, signal: AbortSignal) => Promise<void>;
    phase: SessionState;
    capturing: boolean;
    registerPlayback: (playback: PlaybackController) => () => void;
    playback: () => PlaybackSnapshot;
    reportPlayback: (state: PlaybackState) => void;
    interrupt: (listening?: boolean) => Promise<void>;
    beginListening: () => Promise<boolean>;
    finishListening: (failed?: boolean) => void;
    resume: () => Promise<void>;
  }>()((set, get) => {
    const phaseFor = (session: Session): SessionState =>
      get().capturing
        ? "LISTENING"
        : session.state === "LISTENING"
          ? captureFailed
            ? "ERROR"
            : session.resumeAvailable
              ? "INTERRUPTED"
              : "IDLE"
          : session.state;
    const accept = (session: Session) => {
      if (!board.getState().restore(JSON.stringify(session.board)))
        throw new Error("Invalid board snapshot.");
      set({ session, phase: phaseFor(session) });
    };
    const observeTurn = (turn: Turn) => {
      for (const timing of turn.timings) {
        const key = `${turn.turnId}:${timing.segmentIndex}:${timing.generationMs}:${timing.outcome}`;
        if (observedTimings.has(key)) continue;
        observedTimings.add(key);
        const outcome = timing.outcome === "ready" ? "ok" : "error";
        metrics.record("generation", timing.generationMs, outcome);
        if (timing.llmMs !== null) metrics.record("llm", timing.llmMs, outcome);
      }
    };
    const acceptLesson = (value: z.infer<typeof lessonStateSchema>) => {
      // Publish the canonical snapshot and manifest together; no extra session/turn GET.
      if (!board.getState().restore(JSON.stringify(value.session.board)))
        throw new Error("Invalid board snapshot.");
      observeTurn(value.turn);
      set({
        session: value.session,
        turn: value.turn,
        phase: phaseFor(value.session),
      });
    };
    const mutate = async (action: () => Promise<void>) => {
      if (get().busy) return;
      const operationScope = scope;
      set({ busy: true, error: null });
      try {
        await action();
        if (operationScope !== scope) return;
        set({ retry: null });
      } catch (error) {
        if (operationScope !== scope) return;
        if (
          error instanceof ApiError &&
          [404, 409, 422].includes(error.status)
        ) {
          // These are known rejections, so replaying cannot resolve them.
          const session = get().session;
          if (session) {
            try {
              const canonical = await request(
                `/sessions/${session.id}`,
                sessionSchema,
              );
              accept(canonical);
              set({
                turn: canonical.activeTurnId
                  ? await request(
                      `/sessions/${session.id}/turns/${canonical.activeTurnId}`,
                      turnSchema,
                    )
                  : null,
              });
            } catch {
              /* Keep the last known board; starting a fresh session remains available. */
            }
          }
          set({ error: error.message, retry: null, phase: "ERROR" });
          return;
        }
        set({
          phase: "ERROR",
          error: error instanceof Error ? error.message : "Request failed.",
          retry: () => mutate(action),
        });
      } finally {
        if (operationScope === scope) set({ busy: false });
      }
    };
    return {
      session: null,
      turn: null,
      busy: false,
      error: null,
      retry: null,
      board,
      metrics,
      phase: "IDLE",
      capturing: false,
      registerPlayback: (playback) => {
        controller = playback;
        return () => {
          if (controller === playback) controller = undefined;
        };
      },
      playback: () => {
        const current = controller?.snapshot() ?? {
          cursor: null,
          completedActionIds: [],
          pendingActionIds: [],
        };
        return {
          ...current,
          completedActionIds: [
            ...new Set([
              ...(board
                .getState()
                .document.appliedCommands.map((command) => command.commandId) ??
                []),
              ...current.completedActionIds,
            ]),
          ],
        };
      },
      reportPlayback: (state) => {
        if (get().capturing || interruption) return;
        if (state === "error") set({ phase: "ERROR" });
        else if (
          get().session?.activeTurnId &&
          state === "playing" &&
          ["THINKING", "TEACHING"].includes(get().phase)
        )
          set({ phase: transition(get().phase, "teach") });
        else if (
          get().session?.activeTurnId &&
          ["loading", "waiting"].includes(state)
        )
          set({ phase: "THINKING" });
      },
      interrupt: (listening = false) => {
        if (interruption) return interruption;
        const s = get().session;
        if (!s) return Promise.resolve();
        const cursor = controller?.interrupt() ?? null;
        const pendingRequestId = pendingQuestionRequestId;
        if (!s.activeTurnId && !pendingRequestId) {
          set({ phase: "INTERRUPTED" });
          return Promise.resolve();
        }
        const body = interruptSchema.parse({
          requestId: crypto.randomUUID(),
          baseRevision: s.boardRevision,
          turnId: s.activeTurnId,
          epoch: get().turn?.epoch ?? s.epoch,
          cursor,
          listening,
          ...(pendingRequestId ? { pendingRequestId } : {}),
        });
        invalidate();
        pendingQuestionRequestId = undefined;
        set({
          turn: null,
          busy: true,
          error: null,
          retry: null,
          phase: "INTERRUPTED",
        });
        const operationScope = scope;
        const reconcile = async () => {
          set({ busy: true, error: null });
          try {
            const canonical = await request(
              `/sessions/${s.id}/interrupt`,
              sessionSchema,
              body,
            );
            if (operationScope !== scope) return;
            accept(canonical);
            set({ turn: null, retry: null });
          } catch (error) {
            if (operationScope !== scope) return;
            set({
              error:
                error instanceof Error
                  ? error.message
                  : "Interruption reconciliation failed.",
              phase: "ERROR",
              retry: () => launch(),
            });
            throw error;
          } finally {
            if (operationScope === scope) set({ busy: false });
          }
        };
        const launch = (): Promise<void> => {
          if (interruption) return interruption;
          const running = reconcile().finally(() => {
            if (interruption === running) interruption = undefined;
          });
          interruption = running;
          return running;
        };
        return launch();
      },
      beginListening: async () => {
        captureFailed = false;
        const contextual = !!(
          get().session?.activeTurnId ||
          pendingQuestionRequestId ||
          interruption ||
          get().session?.resumeAvailable
        );
        if (process.env.NODE_ENV === "development")
          console.debug("teaching_trace", {
            event: "listening_gate",
            session_id: get().session?.id,
            turn_id: get().turn?.turnId,
            contextual,
            retry: !!get().retry,
          });
        const gate = pendingQuestionRequestId
          ? get().interrupt(true)
          : get().retry
            ? get().retry!()
            : contextual
              ? get().interrupt(true)
              : Promise.resolve();
        set({ capturing: true, phase: "LISTENING" });
        await gate;
        return contextual;
      },
      finishListening: (failed = false) => {
        captureFailed = failed;
        set({
          capturing: false,
          phase: failed
            ? "ERROR"
            : interruption || get().session?.resumeAvailable
              ? "INTERRUPTED"
              : get().session?.state === "LISTENING"
                ? "IDLE"
                : (get().session?.state ?? "IDLE"),
        });
      },
      resume: async () => {
        if (get().busy || get().retry) return;
        if (get().session?.activeTurnId || pendingQuestionRequestId)
          await get().interrupt();
        const s = get().session;
        if (!s?.resumeAvailable || get().busy || get().retry) return;
        const body = resumeSchema.parse({
          requestId: crypto.randomUUID(),
          baseRevision: s.boardRevision,
          epoch: s.epoch,
        });
        pendingQuestionRequestId = body.requestId;
        set({ phase: "THINKING" });
        metrics.beginTurn();
        await mutate(async () => {
          acceptLesson(
            await request(`/sessions/${s.id}/resume`, lessonStateSchema, body),
          );
          pendingQuestionRequestId = undefined;
        });
      },
      start: async (p) => {
        if (
          get().session?.activeTurnId ||
          pendingQuestionRequestId ||
          interruption
        ) {
          try {
            await get().interrupt();
          } catch {
            /* Explicit fresh session may discard uncertain old context. */
          }
        }
        controller?.stop();
        captureFailed = false;
        invalidate();
        pendingQuestionRequestId = undefined;
        set({ busy: false, retry: null, capturing: false, phase: "IDLE" });
        const body = { ...p, requestId: crypto.randomUUID() };
        await mutate(async () => {
          accept(await request("/sessions", sessionSchema, body));
          metrics.reset();
          observedTimings.clear();
          set({ turn: null });
        });
      },
      ask: async (question, options = {}) => {
        if (get().busy || get().retry) return;
        if (get().session?.activeTurnId) await get().interrupt();
        if (get().busy || get().retry) return;
        const s = get().session;
        if (!s || s.activeTurnId || get().retry) return;
        const body = {
          ...options,
          question,
          requestId: crypto.randomUUID(),
          baseRevision: s.boardRevision,
        };
        metrics.beginTurn();
        pendingQuestionRequestId = body.requestId;
        if (process.env.NODE_ENV === "development")
          console.debug("teaching_trace", {
            event: "question_submitted",
            request_id: body.requestId,
            session_id: s.id,
          });
        captureFailed = false;
        set({ phase: "THINKING" });
        await mutate(async () => {
          acceptLesson(
            await metrics.measure("question_http", () =>
              request(
                `/sessions/${s.id}/lesson-turns`,
                lessonStateSchema,
                body,
              ),
            ),
          );
          pendingQuestionRequestId = undefined;
        });
      },
      deliver: async () => {
        const { session: s, turn: t } = get();
        if (!s || !t || get().retry) return;
        const segment = t.segments.find(
          (v) => v.index === t.acknowledgedIndex + 1,
        );
        if (!segment) return;
        const body = {
          requestId: crypto.randomUUID(),
          baseRevision: s.boardRevision,
          turnId: t.turnId,
          epoch: t.epoch,
          segmentIndex: segment.index,
        };
        await mutate(async () => {
          acceptLesson(
            await metrics.measure("delivery_http", () =>
              request(
                `/sessions/${s.id}/lesson-delivery`,
                lessonStateSchema,
                body,
              ),
            ),
          );
        });
      },
      prefetch: async (index, signal) => {
        const { session, turn } = get();
        if (!session || !turn || signal.aborted) return;
        const result = await metrics.measure(
          "prefetch_http",
          () =>
            request(
              `/sessions/${session.id}/turns/${turn.turnId}/prefetch`,
              turnSchema,
              { epoch: turn.epoch, segmentIndex: index },
              "POST",
              signal,
            ),
          signal,
        );
        if (
          signal.aborted ||
          get().session?.id !== session.id ||
          get().turn?.turnId !== turn.turnId ||
          get().turn?.epoch !== turn.epoch ||
          get().busy ||
          result.acknowledgedIndex < get().turn!.acknowledgedIndex ||
          result.segments.length < get().turn!.segments.length
        )
          return;
        observeTurn(result);
        set({ turn: result });
      },
      preferences: async (p) => {
        const s = get().session;
        if (!s || s.activeTurnId || get().retry) return;
        const body = {
          ...p,
          requestId: crypto.randomUUID(),
          baseRevision: s.boardRevision,
        };
        await mutate(async () =>
          accept(
            await request(`/sessions/${s.id}`, sessionSchema, body, "PATCH"),
          ),
        );
      },
      poll: async (signal) => {
        const { session: s, turn: t } = get();
        if (!s || !t || get().busy || get().retry) return;
        const turn = await request(
          `/sessions/${s.id}/turns/${t.turnId}`,
          turnSchema,
          undefined,
          "GET",
          signal,
        );
        if (
          signal.aborted ||
          get().session?.id !== s.id ||
          get().turn?.turnId !== turn.turnId ||
          get().turn?.epoch !== turn.epoch ||
          get().busy ||
          turn.acknowledgedIndex < get().turn!.acknowledgedIndex ||
          turn.segments.length < get().turn!.segments.length
        )
          return;
        if (turn.status === "failed") {
          const canonical = await request(
            `/sessions/${s.id}`,
            sessionSchema,
            undefined,
            "GET",
            signal,
          );
          if (
            signal.aborted ||
            get().session?.id !== s.id ||
            get().turn?.turnId !== turn.turnId ||
            get().turn?.epoch !== turn.epoch ||
            get().busy
          )
            return;
          accept(canonical);
          set({ error: turn.error?.message ?? "Teaching failed." });
        }
        observeTurn(turn);
        set({ turn });
      },
    };
  });
}
