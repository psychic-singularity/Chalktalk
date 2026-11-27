import { readFileSync } from "node:fs";
import { describe, expect, it, vi, afterEach } from "vitest";
import { z } from "zod";
import { getHealth, healthSchema } from "./health";

const root = new URL("../../../../../", import.meta.url);
const fixtures = JSON.parse(
  readFileSync(new URL("fixtures/health.json", root), "utf8"),
);

function withoutMetadata(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutMetadata);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !["title", "$schema"].includes(key))
        .map(([key, item]) => [key, withoutMetadata(item)]),
    );
  }
  return value;
}

afterEach(() => vi.unstubAllGlobals());

describe("health contract", () => {
  it("agrees with the shared valid and invalid fixtures", () => {
    for (const value of fixtures.valid)
      expect(healthSchema.safeParse(value).success).toBe(true);
    for (const value of fixtures.invalid)
      expect(healthSchema.safeParse(value).success).toBe(false);
  });
  it("matches canonical Pydantic JSON Schema", () => {
    const canonical = JSON.parse(
      readFileSync(new URL("contracts/health.v1.schema.json", root), "utf8"),
    );
    expect(withoutMetadata(z.toJSONSchema(healthSchema))).toEqual(
      withoutMetadata(canonical),
    );
  });
  it("calls the same-origin API and validates its response", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify(fixtures.valid[0])));
    vi.stubGlobal("fetch", fetchMock);
    expect(await getHealth()).toEqual(fixtures.valid[0]);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/health");
  });
  it("rejects HTTP failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
    );
    await expect(getHealth()).rejects.toThrow("503");
  });
  it("rejects invalid backend payloads", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: "ok" }))),
    );
    await expect(getHealth()).rejects.toThrow();
  });
});
