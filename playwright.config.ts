import { defineConfig } from "@playwright/test";

// Start both apps separately using README.md commands, then run npm run test:e2e.
export default defineConfig({
  testDir: "./tests/e2e",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
    browserName: "chromium",
  },
  reporter: "list",
});
