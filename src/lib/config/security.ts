/**
 * Content Security Policy and security headers (AGENTS.md §10).
 *
 * The app is a static export, so Next.js cannot send headers itself. The
 * policy is applied in two places:
 *   1. A `<meta http-equiv="Content-Security-Policy">` tag in production
 *      builds (see `src/app/layout.tsx`), so every static host gets it.
 *   2. Real HTTP headers sent by the static host. `serve.json` is the
 *      reference configuration used by `npm run serve` and the E2E tests;
 *      copy those headers to the production host. Keep it in sync with
 *      this file.
 *
 * Why the exceptions:
 *   - script-src 'unsafe-inline'  Next.js inlines its hydration data as
 *     scripts in the exported HTML. Nonces need a server per request, which
 *     a static export does not have.
 *   - script-src 'wasm-unsafe-eval'  compiling the VTracer WebAssembly.
 *   - style-src 'unsafe-inline'  React `style` attributes.
 *   - img-src blob: data:  previews of uploads and results.
 *   - worker-src blob:  bundlers may start workers from blob URLs.
 */
export const CONTENT_SECURITY_POLICY_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' blob: data:",
  "font-src 'self'",
  "connect-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
] as const;

/** Policy for the `<meta>` tag. `frame-ancestors` is ignored in meta tags. */
export const CONTENT_SECURITY_POLICY = CONTENT_SECURITY_POLICY_DIRECTIVES.join("; ");
