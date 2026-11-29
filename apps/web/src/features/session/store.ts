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
} from "./schema";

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
  }>()((set, get) => {
    const accept = (session: Session) => {
      if (!board.getState().restore(JSON.stringify(session.board)))
        throw new Error("Invalid board snapshot.");
      set({ session });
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
      start: async (p) => {
        if (get().retry) return;
        const body = { ...p, requestId: crypto.randomUUID() };
        await mutate(async () => {
          accept(await request("/sessions", sessionSchema, body));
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
        await mutate(async () => {
          const turn = await request(
            `/sessions/${s.id}/turns`,
            turnSchema,
            body,
          );
          // Fetch canonical messages; never append a second local conversation history.
          const canonical = await request(`/sessions/${s.id}`, sessionSchema);
          accept(canonical);
          set({ turn });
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
          accept(
            await request(
              `/sessions/${s.id}/text-delivery`,
              sessionSchema,
              body,
            ),
          );
          set({
            turn: await request(
              `/sessions/${s.id}/turns/${t.turnId}`,
              turnSchema,
            ),
          });
        });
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
        if (signal.aborted || get().turn?.turnId !== turn.turnId || get().busy)
          return;
        if (turn.status === "failed") {
          accept(
            await request(
              `/sessions/${s.id}`,
              sessionSchema,
              undefined,
              "GET",
              signal,
            ),
          );
          set({ error: turn.error?.message ?? "Teaching failed." });
        }
        set({ turn });
      },
    };
  });
}
