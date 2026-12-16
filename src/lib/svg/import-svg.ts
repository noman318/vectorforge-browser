/**
 * Opens an uploaded SVG file for editing (AGENTS.md §4.1, §10): rejects DTD
 * entities, runs the allowlist sanitiser and normalises the root size. Runs
 * in the import worker (SVGO needs no DOM) and is loaded only when an SVG is
 * uploaded. SVG files are never traced; the sanitised markup is stored as
 * the original.
 */
import { optimize, type CustomPlugin } from "svgo/browser";

import { UploadError } from "@/lib/processing/upload-error";
import { UnsafeSvgError, assertNoEntityDeclarations, sanitizePlugin } from "@/lib/svg/sanitize";

export interface ImportedSvg {
  /** Sanitised markup with `xmlns`, `width`, `height` (px) and `viewBox` on the root. */
  svg: string;
  /** Display size in px. */
  width: number;
  height: number;
}

/** CSS px per unit for absolute lengths. Relative units (%, em) cannot be resolved. */
const PX_PER_UNIT: Record<string, number> = {
  "": 1,
  px: 1,
  pt: 96 / 72,
  pc: 16,
  in: 96,
  cm: 96 / 2.54,
  mm: 96 / 25.4,
};

/** Largest accepted display edge; anything bigger is a broken or hostile size. */
const MAX_EDGE_PX = 100_000;

function parseLength(value: string | undefined): number | null {
  const match = /^\s*([+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(value ?? "");
  const scale = match ? PX_PER_UNIT[(match[2] ?? "").toLowerCase()] : undefined;
  if (!match || scale === undefined) return null;
  const px = Number(match[1]) * scale;
  return Number.isFinite(px) && px > 0 ? px : null;
}

function parseViewBox(value: string | undefined): { width: number; height: number } | null {
  const parts = (value ?? "").trim().split(/[\s,]+/).map(Number);
  const [, , width = 0, height = 0] = parts;
  if (parts.length !== 4 || !parts.every(Number.isFinite) || width <= 0 || height <= 0) return null;
  return { width, height };
}

/** Trims float noise for attribute values. */
const formatNumber = (value: number) => String(Number(value.toFixed(3)));

/**
 * Checks that the root is `<svg>`, resolves its display size and writes it
 * back as px `width`/`height` plus a `viewBox`, so the editor and downloads
 * can rely on all three.
 */
function rootSizePlugin(size: { width: number; height: number }): CustomPlugin {
  return {
    name: "vectorforgeRootSize",
    fn: (root) => {
      const svg = root.children.find((child) => child.type === "element");
      if (!svg || svg.type !== "element" || svg.name !== "svg") {
        throw new UploadError("corrupt-image", "This file is not a valid SVG image.");
      }
      const attributes = svg.attributes;
      const viewBox = parseViewBox(attributes.viewBox);
      let width = parseLength(attributes.width);
      let height = parseLength(attributes.height);
      if (viewBox) {
        if (width === null && height === null) {
          width = viewBox.width;
          height = viewBox.height;
        } else if (width === null && height !== null) {
          width = (height * viewBox.width) / viewBox.height;
        } else if (height === null && width !== null) {
          height = (width * viewBox.height) / viewBox.width;
        }
      }
      if (width === null || height === null) {
        throw new UploadError(
          "corrupt-image",
          "This SVG has no size the editor can use. It needs a viewBox or width and height.",
        );
      }
      if (width > MAX_EDGE_PX || height > MAX_EDGE_PX) {
        throw new UploadError("dimensions-too-large", "This SVG declares a size that is too large to edit.");
      }
      // Without a viewBox, user units are px, so the px size is the viewBox.
      if (!viewBox) attributes.viewBox = `0 0 ${formatNumber(width)} ${formatNumber(height)}`;
      attributes.xmlns = "http://www.w3.org/2000/svg";
      attributes.width = formatNumber(width);
      attributes.height = formatNumber(height);
      size.width = width;
      size.height = height;
      return {};
    },
  };
}

/**
 * Sanitises an uploaded SVG file. No optimisation: the editor shows the file
 * as drawn, with its structure and text intact.
 *
 * @throws UploadError
 */
export function importSvg(bytes: Uint8Array): ImportedSvg {
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes);
  } catch {
    throw new UploadError("corrupt-image", "This SVG file is not valid UTF-8 text and cannot be read.");
  }

  try {
    assertNoEntityDeclarations(text);
  } catch (error) {
    if (error instanceof UnsafeSvgError) throw new UploadError("unsafe-svg", error.message);
    throw error;
  }

  const size = { width: 0, height: 0 };
  let svg: string;
  try {
    svg = optimize(text, { multipass: false, plugins: [sanitizePlugin, rootSizePlugin(size)] }).data;
  } catch (error) {
    if (error instanceof UploadError) throw error;
    throw new UploadError("corrupt-image", "This SVG file is damaged and cannot be read.");
  }
  return { svg, width: size.width, height: size.height };
}
