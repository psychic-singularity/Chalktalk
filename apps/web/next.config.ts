import { loadEnvConfig } from "@next/env";
import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
import { z } from "zod";

// Next.js otherwise loads .env relative to apps/web, not the repository root.
loadEnvConfig(fileURLToPath(new URL("../../", import.meta.url)));

const apiOrigin = z
  .url()
  .refine((value) => {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      url.pathname === "/" &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password
    );
  }, "API_INTERNAL_BASE_URL must be an HTTP(S) origin without credentials or a path")
  .parse(process.env.API_INTERNAL_BASE_URL ?? "http://127.0.0.1:8000");

const config: NextConfig = {
  async rewrites() {
    return [
      {
        source: "/api/voice/:path*",
        destination: `${apiOrigin.replace(/\/$/, "")}/api/voice/:path*`,
      },
      {
        source: "/api/v1/:path*",
        destination: `${apiOrigin.replace(/\/$/, "")}/api/v1/:path*`,
      },
    ];
  },
};

export default config;
