import { createStore } from "zustand/vanilla";
import type { BoardDocument } from "./schema";
import { boardDocumentSchema } from "./schema";
import {
  emptyBoard,
  executeCommands,
  restoreDocument,
  type ExecutionResult,
} from "./reducer";

export type BoardStore = {
  document: BoardDocument;
  animations: Record<string, number>;
  progress: Record<string, number>;
  error: string | null;
  execute: (input: unknown) => ExecutionResult;
  serialize: () => string;
  restore: (json: string) => boolean;
  setLayout: (input: unknown) => boolean;
};

/** Per-board factory avoids leaking board state across SSR requests or playgrounds. */
export function createBoardStore() {
  return createStore<BoardStore>()((set, get) => ({
    document: emptyBoard(),
    animations: {},
    progress: {},
    error: null,
    setLayout: (input) => {
      const parsed = boardDocumentSchema.safeParse({
        ...get().document,
        layout: input,
      });
      if (!parsed.success) {
        set({
          error:
            "Invalid layout metadata: check IDs, groups and relationships.",
        });
        return false;
      }
      set({ document: parsed.data, error: null });
      return true;
    },
    execute: (input) => {
      const result = executeCommands(get().document, input);
      if (result.ok) {
        const active = new Set(result.document.objects.map((o) => o.id));
        const animations = Object.fromEntries(
          Object.entries({ ...get().animations, ...result.animations }).filter(
            ([id]) => active.has(id),
          ),
        );
        set({
          document: result.document,
          animations,
          progress: {},
          error: null,
        });
      } else set({ error: result.error });
      return result;
    },
    serialize: () => JSON.stringify(get().document),
    restore: (json) => {
      try {
        set({
          document: restoreDocument(json),
          animations: {},
          progress: {},
          error: null,
        });
        return true;
      } catch {
        set({
          error:
            "Invalid snapshot: check version, IDs, geometry and size. Board unchanged.",
        });
        return false;
      }
    },
  }));
}

export type BoardStoreApi = ReturnType<typeof createBoardStore>;
