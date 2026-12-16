/**
 * Central limits (AGENTS.md §4). Every size, count and time limit lives here
 * so the UI, the worker and storage agree.
 */

import type { ConversionMode } from "@/types/conversion";

const MB = 1024 * 1024;

/** Accepted raster uploads (§4.1). */
export const UPLOAD_LIMITS = {
  maxFileSizeBytes: 25 * MB,
  maxWidthPx: 10_000,
  maxHeightPx: 10_000,
  /** SVG files opened for editing are parsed in memory, so they get a lower cap. */
  maxSvgBytes: 10 * MB,
} as const;

/**
 * Tracing budget, in pixels. Larger images are downscaled before tracing and
 * the SVG is scaled back to the original size with `viewBox`.
 *
 * Measured 2026-12-16 with VTracer 1.0.0 on real photographs: trace time
 * grows faster than pixel count (1 MP ≈ 2–5 s, 8–9 MP ≈ 30–145 s), while
 * black-and-white tracing stays near 0.1 s per MP. The budgets keep typical
 * photos far below `JOB_LIMITS.timeoutMs`.
 */
export const TRACE_LIMITS = {
  /** Colour mode. Flat artwork is fast; photos in colour mode take ~10–20 s. */
  colorMaxPixels: 2_000_000,
  /** Photo mode: many small regions per pixel. */
  photoMaxPixels: 1_000_000,
  /** Black & white: binary regions trace quickly. */
  blackWhiteMaxPixels: 4_000_000,
  /** Budget used instead (when lower) when the device reports little memory. */
  lowMemoryMaxPixels: 1_000_000,
  /** `navigator.deviceMemory` (GiB) at or below which the low budget applies. */
  lowMemoryThresholdGiB: 2,
} as const;

/** Conversion job limits (§4.2, §6). */
export const JOB_LIMITS = {
  /** The worker is terminated after this long. */
  timeoutMs: 120_000,
  /** A background removal preview is abandoned after this long. */
  previewTimeoutMs: 30_000,
  /** The import worker (validate, decode, re-encode an upload) is terminated after this long. */
  importTimeoutMs: 60_000,
} as const;

/** Inclusive ranges for conversion options (§4.2, §4.3). */
export const OPTION_RANGES = {
  colors: { min: 2, max: 32 },
  threshold: { min: 0, max: 255 },
  backgroundTolerance: { min: 0, max: 100 },
} as const;

/** Recent conversions kept in IndexedDB (§4.6). */
export const HISTORY_LIMITS = {
  defaultRecentItems: 20,
  minRecentItems: 1,
  maxRecentItems: 50,
} as const;

/** PNG download (§4.7). */
export const EXPORT_LIMITS = {
  pngScales: [1, 2, 4] as const,
  maxPngEdgePx: 4096,
} as const;

/**
 * Pixel budget for tracing in `mode` on this device. `navigator.deviceMemory`
 * is only available in Chromium browsers (also inside workers); elsewhere
 * the normal budget applies.
 */
export function getTraceBudget(mode: ConversionMode): number {
  const budget =
    mode === "photo"
      ? TRACE_LIMITS.photoMaxPixels
      : mode === "blackWhite"
        ? TRACE_LIMITS.blackWhiteMaxPixels
        : TRACE_LIMITS.colorMaxPixels;
  const memory =
    typeof navigator !== "undefined" && "deviceMemory" in navigator
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined;
  if (memory !== undefined && memory <= TRACE_LIMITS.lowMemoryThresholdGiB) {
    return Math.min(budget, TRACE_LIMITS.lowMemoryMaxPixels);
  }
  return budget;
}
