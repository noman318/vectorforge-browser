import { getTraceBudget } from "@/lib/config/limits";
import { toVtracerOptions } from "@/lib/config/presets";
import { loadVtracer, traceRgba } from "@/lib/processing/vtracer";
import { countShapes } from "@/lib/svg/count-shapes";
import { finalizeTracedSvg } from "@/lib/svg/finalize";
import type {
  ConversionErrorCode,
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

/**
 * Decodes the stored original and downscales it to the tracing budget.
 * Transparent pixels stay transparent; VTracer traces no shapes for them.
 */
async function preparePixels(image: Blob, budget: number): Promise<PreparedPixels> {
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
  const prepared = await preparePixels(image, getTraceBudget(options.mode));

  onStage("tracing");
  try {
    await loadVtracer();
  } catch {
    throw new ConversionError("engine-load-failed", "The tracing engine could not be loaded.");
  }
  let raw: string;
  try {
    raw = await traceRgba(
      prepared.pixels,
      prepared.traceWidth,
      prepared.traceHeight,
      toVtracerOptions(options),
    );
  } catch {
    throw new ConversionError("trace-failed", "Tracing failed for this image.");
  }

  onStage("optimizing");
  let svg: string;
  try {
    svg = finalizeTracedSvg(raw, prepared);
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
