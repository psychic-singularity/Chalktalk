import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inspectLayout } from "../board/layout";
import { boardDocumentSchema } from "../board/schema";

const artifact = process.env.LIVE_GRAPH_ARTIFACT;
describe.skipIf(!artifact)("opt-in live graph renderer evidence", () => {
  it("validates every actual BFS/DFS frame, stable geometry and current-node highlighting", () => {
    const results = JSON.parse(readFileSync(artifact!, "utf8"));
    expect(results).toHaveLength(2);
    for (const result of results) {
      expect(result.passed).toBe(true);
      expect(result.error).toBeNull();
      let frozen: unknown;
      const processed: string[] = [];
      for (const step of result.steps) {
        const board = boardDocumentSchema.parse(step.board);
        expect(inspectLayout(board).issues).toEqual([]);
        const nodes = board.objects.filter(
          (object) => object.data.kind === "circle",
        );
        const geometry = nodes.map((object) => ({
          id: object.id,
          data: object.data,
        }));
        if (frozen) expect(geometry).toEqual(frozen);
        frozen = geometry;
        if (step.frame) {
          processed.push(step.frame.current);
          expect(step.frame.visited).toEqual(processed);
          const current = nodes.find((object) =>
            object.semantic?.label.endsWith(`_${step.frame.current}]`),
          );
          expect(current).toBeDefined();
          expect(
            board.objects
              .filter((object) => object.highlighted)
              .map((object) => object.id),
          ).toEqual([current!.id]);
        }
      }
      expect(new Set(processed).size).toBe(processed.length);
      expect(result.steps.at(-1).frame.frontier).toEqual([]);
      expect(result.steps.at(-1).segment.isFinal).toBe(true);
    }
  });
});
