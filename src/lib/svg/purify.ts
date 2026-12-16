import DOMPurify, { type Config } from "dompurify";

/**
 * Second sanitising pass (AGENTS.md §10), run on the main thread right
 * before rendering. The first pass — the allowlist plugin in
 * `sanitize.ts` — already ran in a worker; this one uses the browser's own
 * parser and DOMPurify's SVG profile as defence in depth.
 */
const CONFIG = {
  USE_PROFILES: { svg: true },
  // DOMPurify drops `<use>` because it can load external files. The first
  // pass only keeps links inside the document; the hook below checks again.
  ADD_TAGS: ["use"],
} satisfies Config;

let hookInstalled = false;

function installHook(): void {
  if (hookInstalled) return;
  hookInstalled = true;
  DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    for (const name of ["href", "xlink:href"]) {
      const value = node.getAttribute?.(name);
      if (value !== null && value !== undefined && !value.trim().startsWith("#")) {
        node.removeAttribute(name);
      }
    }
  });
}

/**
 * Purifies SVG markup and returns its root `<svg>` element (parsed by the
 * HTML parser, which handles SVG case and namespaces), or `null` when
 * nothing usable is left.
 */
export function purifySvgElement(svg: string): SVGSVGElement | null {
  installHook();
  const body = DOMPurify.sanitize(svg, { ...CONFIG, RETURN_DOM: true });
  const root = body?.firstElementChild;
  return root instanceof SVGSVGElement ? root : null;
}

/** Purifies SVG markup for an `<img>` or a download; `""` when nothing usable is left. */
export function purifySvg(svg: string): string {
  const root = purifySvgElement(svg);
  return root ? new XMLSerializer().serializeToString(root) : "";
}
