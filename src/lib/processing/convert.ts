import { getTraceBudget } from "@/lib/config/limits";
import { toVtracerOptions } from "@/lib/config/presets";
import {
  TRANSPARENT_PADDING,
  flattenOntoWhite,
  hardenAlpha,
  padWithTransparency,
  removeBackground,
  type BackgroundRemoval,
} from "@/lib/processing/background";
import { loadVtracer, traceRgba } from "@/lib/processing/vtracer";
import { countShapes } from "@/lib/svg/count-shapes";
import { finalizeTracedSvg } from "@/lib/svg/finalize";
import type {
  ConversionErrorCode,
  ConversionMode,
  ConversionOptions,
  ConversionStage,
} from "@/types/conversion";

export class ConversionError extends Error {
  readonly code: ConversionErrorCode;

  constructor(code: ConversionErrorCode, message: string) {
    super(message);
    this.name = "ConversionError";
    this.code = code;
  }
}

export interface ConversionResult {
  /** Sanitised, optimised SVG with `viewBox` and the original size. */
  svg: string;
  /** Original image size in pixels (the SVG's `width`/`height`). */
  width: number;
  height: number;
}

interface PreparedPixels {
  pixels: Uint8Array;
  /** Traced size, after downscaling to the budget. */
  traceWidth: number;
  traceHeight: number;
  /** Original size. */
  width: number;
  height: number;
}

/** Decodes the stored original and downscales it to the tracing budget. */
async function decodePixels(image: Blob, budget: number): Promise<PreparedPixels> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(image);
  } catch {
    throw new ConversionError("decode-failed", "The image could not be read.");
  }
  try {
    const { width, height } = bitmap;
    const scale = Math.min(1, Math.sqrt(budget / (width * height)));
    const traceWidth = Math.max(1, Math.round(width * scale));
    const traceHeight = Math.max(1, Math.round(height * scale));

    const canvas = new OffscreenCanvas(traceWidth, traceHeight);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new ConversionError("decode-failed", "The image could not be prepared.");
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, traceWidth, traceHeight);
    const { data } = context.getImageData(0, 0, traceWidth, traceHeight);
    return {
      pixels: new Uint8Array(data.buffer, data.byteOffset, data.byteLength),
      traceWidth,
      traceHeight,
      width,
      height,
    };
  } finally {
    bitmap.close();
  }
}

/**
 * Step 1 of the pipeline, shared by the conversion and the background
 * preview so the preview shows exactly the pixels that are traced: decode,
 * downscale to the budget of `mode`, optionally remove the background, then
 * make every pixel fully transparent or fully opaque.
 */
async function preparePixels(
  image: Blob,
  mode: ConversionMode,
  background: { tolerance: number } | null,
): Promise<PreparedPixels & { removal: BackgroundRemoval | null; transparent: boolean }> {
  const prepared = await decodePixels(image, getTraceBudget(mode));
  const removal = background
    ? removeBackground(prepared.pixels, prepared.traceWidth, prepared.traceHeight, background.tolerance)
    : null;
  const transparent = hardenAlpha(prepared.pixels);
  return { ...prepared, removal, transparent };
}

export interface BackgroundPreview {
  /** RGBA pixels at the traced size; removed background is transparent. */
  pixels: Uint8Array;
  width: number;
  height: number;
  removal: BackgroundRemoval;
}

/** Background removal preview (AGENTS.md §4.3): the prepared pixels, untraced. */
export async function previewBackground(
  image: Blob,
  mode: ConversionMode,
  tolerance: number,
): Promise<BackgroundPreview> {
  const prepared = await preparePixels(image, mode, { tolerance });
  return {
    pixels: prepared.pixels,
    width: prepared.traceWidth,
    height: prepared.traceHeight,
    removal: prepared.removal ?? { removed: 0, color: null },
  };
}

/**
 * The conversion pipeline (AGENTS.md §4.2), run in the convert worker:
 * prepare → trace → sanitise and optimise. `onStage` reports each real
 * stage as it starts; there is no percentage because VTracer reports none.
 *
 * @throws ConversionError
 */
export async function convertImage(
  image: Blob,
  options: ConversionOptions,
  onStage: (stage: ConversionStage) => void,
): Promise<ConversionResult> {
  onStage("preparing");
  const prepared = await preparePixels(
    image,
    options.mode,
    options.removeBackground ? { tolerance: options.backgroundTolerance } : null,
  );

  // Transparent pixels must not become shapes (see `background.ts`).
  let trace = { pixels: prepared.pixels, width: prepared.traceWidth, height: prepared.traceHeight };
  let offset = 0;
  if (prepared.transparent) {
    if (options.mode === "blackWhite") {
      flattenOntoWhite(trace.pixels);
    } else {
      trace = padWithTransparency(trace.pixels, trace.width, trace.height);
      offset = TRANSPARENT_PADDING;
    }
  }

  onStage("tracing");
  try {
    await loadVtracer();
  } catch {
    throw new ConversionError("engine-load-failed", "The tracing engine could not be loaded.");
  }
  let raw: string;
  try {
    raw = await traceRgba(trace.pixels, trace.width, trace.height, toVtracerOptions(options));
  } catch {
    throw new ConversionError("trace-failed", "Tracing failed for this image.");
  }

  onStage("optimizing");
  let svg: string;
  try {
    svg = finalizeTracedSvg(raw, { ...prepared, offset });
  } catch {
    throw new ConversionError("optimize-failed", "The traced result could not be optimised.");
  }
  if (countShapes(svg) === 0) {
    throw new ConversionError(
      "empty-result",
      "Nothing was traced. The image may be empty, fully transparent or a single flat colour removed by the settings.",
    );
  }
  return { svg, width: prepared.width, height: prepared.height };
}
