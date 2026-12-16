import { defineConfig, devices } from "@playwright/test";

const PORT = 4173;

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
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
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
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
