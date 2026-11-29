import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { demoTreeCommands } from "./demo-board";

it("teaching tree fixture is authored with existing layout helpers", () => {
  const path = resolve(process.cwd(), "../../fixtures/teaching-tree.json");
  const commands = demoTreeCommands();
  if (process.env.UPDATE_TEACHING_FIXTURE === "1")
    writeFileSync(path, JSON.stringify(commands, null, 2) + "\n");
  expect(JSON.parse(readFileSync(path, "utf8"))).toEqual(commands);
});
