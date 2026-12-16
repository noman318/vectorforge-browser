import type { NextConfig } from "next";

/**
 * Static export only (AGENTS.md §2): `next build` writes plain files to
 * `out/` that run from any static host. No server code, API routes, Server
 * Actions, middleware or `headers()` — a static export cannot use them.
 * Security headers are documented in `src/lib/config/security.ts` and
 * `serve.json`.
 */
const nextConfig: NextConfig = {
  output: "export",
  poweredByHeader: false,
  reactStrictMode: true,
  // `next/image` optimisation needs a server.
  images: { unoptimized: true },
};

export default nextConfig;
