/**
 * VTracer (WebAssembly) for the convert worker. The module is fetched and
 * compiled on the first trace only (AGENTS.md §6: lazy-loaded).
 */
import { init, vectorize_rgba } from "@/lib/processing/vtracer/glue";

/** Options passed to VTracer; names match `@visioncortex/vtracer`'s `Options`. */
export interface VtracerOptions {
  preset: "bw" | "poster" | "photo";
  mode: "spline";
  /** Auto-quantise to this many colours (colour and photo). */
  maxColors?: number;
  /** Binary mode: foreground when intensity is below this (0–255). */
  binaryThreshold?: number;
  /** Discard patches with a side shorter than this many pixels. */
  filterSpeckle: number;
  /** Decimal places in path data. */
  pathPrecision: number;
  /** Minimum angle (degrees) treated as a corner; higher is smoother. */
  cornerThreshold: number;
  /** Subdivide-smooth until segments are shorter than this (px). */
  lengthThreshold: number;
  /** Curve simplification tolerance in px; omitted means off. */
  simplify?: number;
}

let ready: Promise<void> | null = null;

function load(): Promise<void> {
  ready ??= init(new URL("./vtracer_wasm_bg.wasm", import.meta.url)).catch((error: unknown) => {
    ready = null;
    throw error;
  });
  return ready;
}

/** Traces RGBA pixels to SVG markup (unsanitised, no `viewBox`). */
export async function traceRgba(
  pixels: Uint8Array,
  width: number,
  height: number,
  options: VtracerOptions,
): Promise<string> {
  await load();
  return vectorize_rgba(pixels, width, height, { ...options });
}

/** Loads the module without tracing, so load failures get their own message. */
export function loadVtracer(): Promise<void> {
  return load();
}
