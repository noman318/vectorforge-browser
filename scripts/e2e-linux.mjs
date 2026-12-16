/**
 * Runs the E2E suite inside Playwright's official Linux image, for engines
 * that cannot run here (Playwright's WebKit for Windows has no OffscreenCanvas
 * in workers). Usage: `npm run test:e2e:linux -- --project=webkit`.
 *
 * The project is mounted read-only and copied inside the container without
 * `node_modules`, `.next` and `out`, then installed with `npm ci`: native
 * dependencies differ between Windows and Linux. Requires Docker.
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { devDependencies } = JSON.parse(readFileSync("package.json", "utf8"));
const image = `mcr.microsoft.com/playwright:v${devDependencies["@playwright/test"]}-noble`;
const args = process.argv.slice(2).map((arg) => `'${arg.replace(/'/g, "'\\''")}'`).join(" ");

const script = [
  "set -e",
  "mkdir -p /app",
  "tar -C /src --exclude=./node_modules --exclude=./.next --exclude=./out --exclude=./test-results -cf - . | tar -C /app -xf -",
  "cd /app",
  "npm ci --no-audit --no-fund",
  `npx playwright test ${args}`,
].join(" && ");

const result = spawnSync(
  "docker",
  ["run", "--rm", "--ipc=host", "-v", `${process.cwd()}:/src:ro`, image, "bash", "-c", script],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
