/**
 * Downloads (AGENTS.md §4.7): SVG as edited, and PNG rendered through a
 * canvas. Rendering SVG to pixels needs an `<img>` (workers cannot decode
 * SVG), so the PNG is drawn on the main thread; the size cap keeps it short.
 */
import { EXPORT_LIMITS } from "@/lib/config/limits";
import type { PngScale } from "@/store/preferences-store";

/** Characters not allowed in file names on common systems, and control characters. */
const UNSAFE_NAME = /[\\/:*?"<>|\u0000-\u001f\u007f]+/g;

/** The uploaded name without its extension, safe as a file name: `logo.png` → `logo`. */
export function baseName(name: string): string {
  const withoutExtension = name.replace(/\.[^.]*$/, "");
  const safe = withoutExtension.replace(UNSAFE_NAME, "-").replace(/^[.\s-]+|[.\s]+$/g, "").slice(0, 200);
  return safe || "image";
}

export const svgFileName = (name: string) => `${baseName(name)}.svg`;

/** `logo.png` → `logo.png` at 1×, `logo@2x.png` at 2×. */
export const pngFileName = (name: string, scale: PngScale) =>
  `${baseName(name)}${scale === 1 ? "" : `@${scale}x`}.png`;

/** PNG size for `scale`, with the longest edge limited to `EXPORT_LIMITS.maxPngEdgePx`. */
export function pngSize(width: number, height: number, scale: PngScale): { width: number; height: number; capped: boolean } {
  const longest = Math.max(width, height) * scale;
  const factor = longest > EXPORT_LIMITS.maxPngEdgePx ? EXPORT_LIMITS.maxPngEdgePx / longest : 1;
  return {
    width: Math.max(1, Math.round(width * scale * factor)),
    height: Math.max(1, Math.round(height * scale * factor)),
    capped: factor < 1,
  };
}

/** Saves `blob` as `fileName` through a temporary link. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  // The browser has started the download by now; free the blob a little later.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export class PngRenderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PngRenderError";
  }
}

/**
 * Renders SVG markup (serialised from the editor model) to a PNG of
 * `width`×`height` pixels.
 *
 * @throws PngRenderError
 */
export async function renderPng(svg: string, width: number, height: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new PngRenderError("The SVG could not be drawn as an image.");
    }
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new PngRenderError("This browser cannot make an image this large.");
    context.drawImage(image, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new PngRenderError("This browser cannot make an image this large.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
