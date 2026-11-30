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
} from "./schema";
import { PipelineMetrics } from "../voice/metrics";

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

async function request<T>(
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
  }>()((set, get) => {
    const accept = (session: Session) => {
      if (!board.getState().restore(JSON.stringify(session.board)))
        throw new Error("Invalid board snapshot.");
      set({ session });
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
      set({ session: value.session, turn: value.turn });
    };
    const mutate = async (action: () => Promise<void>) => {
      if (get().busy) return;
      set({ busy: true, error: null });
      try {
        await action();
        set({ retry: null });
      } catch (error) {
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
          set({ error: error.message, retry: null });
          return;
        }
        set({
          error: error instanceof Error ? error.message : "Request failed.",
          retry: () => mutate(action),
        });
      } finally {
        set({ busy: false });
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
      start: async (p) => {
        if (get().retry) return;
        const body = { ...p, requestId: crypto.randomUUID() };
        await mutate(async () => {
          accept(await request("/sessions", sessionSchema, body));
          metrics.reset();
          observedTimings.clear();
          set({ turn: null });
        });
      },
      ask: async (question, options = {}) => {
        const s = get().session;
        if (!s || s.activeTurnId || get().retry) return;
        const body = {
          ...options,
          question,
          requestId: crypto.randomUUID(),
          baseRevision: s.boardRevision,
        };
        metrics.beginTurn();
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
