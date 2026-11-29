import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { teachingScenes } from "./teaching-scenes";

it("teaching scene fixtures retain deterministic layout-helper provenance", () => {
  const path = resolve(process.cwd(), "../../fixtures/teaching-scenes.json");
  const scenes = teachingScenes();
  if (process.env.UPDATE_TEACHING_FIXTURE === "1")
    writeFileSync(path, JSON.stringify(scenes, null, 2) + "\n");
  expect(JSON.parse(readFileSync(path, "utf8"))).toEqual(scenes);
});
