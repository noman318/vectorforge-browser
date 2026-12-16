import DOMPurify from "dompurify";

/**
 * Second sanitising pass (AGENTS.md §10), run on the main thread right
 * before rendering. The first pass — the allowlist plugin in
 * `sanitize.ts` — already ran in the worker; this one uses the browser's
 * own parser and DOMPurify's SVG profile as defence in depth.
 */
export function purifySvg(svg: string): string {
  return DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true },
  });
}
