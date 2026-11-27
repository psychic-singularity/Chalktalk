import { z } from "zod";

// Counterpart of apps/api/app/schemas/health.py; parity is tested against JSON Schema.
export const healthSchema = z.strictObject({
  status: z.literal("ok"),
  mode: z.enum(["fixture", "live"]),
});

export type HealthResponse = z.infer<typeof healthSchema>;

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  const response = await fetch("/api/v1/health", {
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(5000),
  });
  if (!response.ok)
    throw new Error(`Health request failed (${response.status})`);
  return healthSchema.parse(await response.json());
}
