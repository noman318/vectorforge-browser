import { defineConfig, devices } from "@playwright/test";

/**
 * Builds the guide PDF (`npm run docs:guide`): screenshots of the real static
 * build, served exactly as in the E2E tests, rendered into
 * `docs/VectorForge-Browser-Guide.pdf`. Chromium only (PDF printing).
 */
export default defineConfig({
  testDir: ".",
  testMatch: "build-guide.spec.ts",
  reporter: "list",
  timeout: 180_000,
  use: { baseURL: "http://localhost:4173", ...devices["Desktop Chrome"], deviceScaleFactor: 2 },
  webServer: {
    command: "npm run build && npm run serve",
    url: "http://localhost:4173",
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
