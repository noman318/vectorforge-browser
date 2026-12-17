import { defineConfig, devices } from "@playwright/test";

import { BASE_URL, TOUR_SEEN } from "../../tests/e2e/fixtures/preferences";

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
  use: { baseURL: BASE_URL, ...devices["Desktop Chrome"], deviceScaleFactor: 2, storageState: TOUR_SEEN },
  webServer: {
    command: "npm run build && npm run serve",
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
