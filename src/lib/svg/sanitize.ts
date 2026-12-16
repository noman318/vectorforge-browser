/**
 * Allowlist SVG sanitiser (AGENTS.md §10), written as an SVGO plugin so it
 * runs without a DOM — inside the convert worker. Used for traced output now
 * and for imported SVG files later. DOMPurify runs as a second pass on the
 * main thread before rendering (`src/lib/svg/purify.ts`).
 *
 * Everything is allowlisted — elements, attributes and inline CSS
 * properties — so anything unknown is removed. Links may only point inside
 * the document. Ported from VectorForge's `svg-sanitizer.ts`.
 */
import type { CustomPlugin, XastElement, XastParent } from "svgo/browser";

/**
 * Elements kept. Anything else, including `script`, `foreignObject`,
 * `iframe`, `image`, `style`, `filter` and animation elements, is removed
 * together with its children (except those in CONVERT_TO_GROUP).
 */
const ALLOWED_ELEMENTS = new Set([
  "svg", "g", "defs", "symbol", "use", "title", "desc",
  "path", "rect", "circle", "ellipse", "line", "polyline", "polygon",
  "text", "tspan",
  "linearGradient", "radialGradient", "stop", "clipPath", "mask", "pattern",
]);

/** Attributes kept on allowed elements. Event handlers are never listed. */
const ALLOWED_ATTRIBUTES = new Set([
  // Structure and namespaces
  "xmlns", "xmlns:xlink", "version", "id", "class", "viewBox", "preserveAspectRatio",
  "transform", "style", "xml:space",
  // Geometry
  "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "fr",
  "width", "height", "d", "points", "pathLength",
  // Paint
  "fill", "fill-opacity", "fill-rule",
  "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin",
  "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset",
  "opacity", "color", "display", "visibility", "vector-effect", "paint-order",
  "shape-rendering", "clip-path", "clip-rule", "mask",
  // Gradients, patterns, clipping
  "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform", "spreadMethod",
  "patternUnits", "patternContentUnits", "patternTransform",
  "clipPathUnits", "maskUnits", "maskContentUnits",
  // Text
  "font-family", "font-size", "font-weight", "font-style", "font-variant",
  "text-anchor", "dominant-baseline", "letter-spacing", "word-spacing",
  "dx", "dy", "rotate", "textLength", "lengthAdjust",
  // Internal references only; values are checked below
  "href", "xlink:href",
]);

/** CSS properties kept in `style` attributes. */
const ALLOWED_STYLE_PROPERTIES = new Set([
  "fill", "fill-opacity", "fill-rule",
  "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin",
  "stroke-miterlimit", "stroke-dasharray", "stroke-dashoffset",
  "opacity", "color", "display", "visibility", "vector-effect", "paint-order",
  "clip-path", "clip-rule", "mask", "stop-color", "stop-opacity",
  "font-family", "font-size", "font-weight", "font-style", "font-variant",
  "text-anchor", "dominant-baseline", "letter-spacing", "word-spacing",
]);

const LINK_ATTRIBUTES = new Set(["href", "xlink:href"]);

/**
 * Containers turned into plain groups instead of being removed, so the
 * artwork inside survives: `<a>` (links stripped) and `<switch>`.
 */
const CONVERT_TO_GROUP = new Set(["a", "switch"]);

/** Script and data URLs, legacy CSS script hooks and CSS imports. */
const DANGEROUS_VALUE =
  /javascript:|vbscript:|livescript:|data:|expression\(|@import|behavior:|-moz-binding|binding:/i;

/** Every `url(...)` must reference a fragment in this document. */
const URL_REFERENCE = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;

export class UnsafeSvgError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeSvgError";
  }
}

/**
 * Removes whitespace and control characters that browsers ignore inside
 * URLs and CSS, so `java\tscript:` cannot slip past the checks.
 */
function normalise(value: string): string {
  return value.replace(/[\s\u0000-\u001f\u007f]+/g, "");
}

function hasOnlyLocalUrls(value: string): boolean {
  for (const match of value.matchAll(URL_REFERENCE)) {
    if (!(match[2] ?? "").trim().startsWith("#")) return false;
  }
  return true;
}

function isSafeValue(value: string): boolean {
  const compact = normalise(value);
  // CSS escapes (`\75rl(`) can disguise any of the checks below.
  if (compact.includes("\\")) return false;
  if (DANGEROUS_VALUE.test(compact)) return false;
  return hasOnlyLocalUrls(value);
}

/** Rebuilds a `style` attribute from allowlisted declarations. */
function sanitizeStyle(style: string): string {
  const kept: string[] = [];
  for (const declaration of style.split(";")) {
    const separator = declaration.indexOf(":");
    if (separator === -1) continue;
    const property = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).trim();
    if (ALLOWED_STYLE_PROPERTIES.has(property) && value && isSafeValue(value)) {
      kept.push(`${property}:${value}`);
    }
  }
  return kept.join(";");
}

/**
 * Rejects documents that declare DTD entities. Entity expansion enables
 * "billion laughs" memory exhaustion and is never needed for artwork.
 */
export function assertNoEntityDeclarations(markup: string): void {
  if (/<!ENTITY/i.test(markup) || /<!DOCTYPE[^>]*\[/i.test(markup)) {
    throw new UnsafeSvgError("SVG files with entity declarations are not supported.");
  }
}

function removeNode(node: XastElement, parentNode: XastParent): void {
  // Replacing the array (not splicing) keeps SVGO's ongoing iteration intact.
  parentNode.children = parentNode.children.filter((child) => child !== node);
}

/**
 * SVGO plugin enforcing the allowlists. Must run before any other plugin so
 * later plugins only ever see safe content.
 */
export const sanitizePlugin: CustomPlugin = {
  name: "vectorforgeSanitize",
  fn: () => ({
    element: {
      enter(node, parentNode) {
        if (CONVERT_TO_GROUP.has(node.name)) {
          node.name = "g";
          for (const name of Object.keys(node.attributes)) {
            if (name !== "transform" && name !== "id") delete node.attributes[name];
          }
        }

        if (!ALLOWED_ELEMENTS.has(node.name)) {
          removeNode(node, parentNode);
          return;
        }

        for (const [name, value] of Object.entries(node.attributes)) {
          let keep = ALLOWED_ATTRIBUTES.has(name) && isSafeValue(value);
          if (keep && LINK_ATTRIBUTES.has(name)) keep = normalise(value).startsWith("#");
          if (keep && name === "style") {
            const style = sanitizeStyle(value);
            if (style) node.attributes.style = style;
            keep = style !== "";
          }
          if (!keep) delete node.attributes[name];
        }

        // A <use> whose link was removed references nothing.
        if (node.name === "use" && !node.attributes.href && !node.attributes["xlink:href"]) {
          removeNode(node, parentNode);
        }
      },
    },
  }),
};
