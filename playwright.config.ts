import { defineConfig, devices } from "@playwright/test";

import { BASE_URL, TOUR_SEEN } from "./tests/e2e/fixtures/preferences";

/**
 * E2E tests run against the static export (`out/`) served by a plain static
 * server with the reference headers in `serve.json` — the same files a real
 * host serves, with no Node.js runtime behind them.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: "list",
  use: {
    baseURL: BASE_URL,
    trace: "on-first-retry",
    // The first-visit tour is a modal dialog; tests start with it seen.
    storageState: TOUR_SEEN,
  },
  // All three engines must pass (AGENTS.md §12). Playwright's WebKit build for
  // Windows has no OffscreenCanvas in workers, so run WebKit on Linux or macOS
  // (`npm run test:e2e:linux` runs the suite in Playwright's Linux image).
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: {
    command: "npm run build && npm run serve",
    url: BASE_URL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
