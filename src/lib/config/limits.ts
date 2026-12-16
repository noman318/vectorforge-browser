/**
 * Central limits (AGENTS.md §4). Every size, count and time limit lives here
 * so the UI, the worker and storage agree.
 */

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
 */
export const TRACE_LIMITS = {
  maxPixels: 4_000_000,
  /** Photographs produce far more regions per pixel than flat artwork. */
  photoMaxPixels: 2_000_000,
  /** Budget used instead when the device reports little memory. */
  lowMemoryMaxPixels: 1_000_000,
  /** `navigator.deviceMemory` (GiB) at or below which the low budget applies. */
  lowMemoryThresholdGiB: 2,
} as const;

/** Conversion job limits (§4.2, §6). */
export const JOB_LIMITS = {
  /** The worker is terminated after this long. */
  timeoutMs: 120_000,
  /** The import worker (validate, decode, re-encode an upload) is terminated after this long. */
  importTimeoutMs: 60_000,
} as const;

/** Inclusive ranges for conversion options (§4.2, §4.3). */
export const OPTION_RANGES = {
  colorCount: { min: 2, max: 32 },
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
 * Pixel budget for tracing on this device. `navigator.deviceMemory` is only
 * available in Chromium browsers; elsewhere the normal budget applies.
 */
export function getTraceBudget(isPhoto: boolean): number {
  const memory =
    typeof navigator !== "undefined" && "deviceMemory" in navigator
      ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory
      : undefined;
  if (memory !== undefined && memory <= TRACE_LIMITS.lowMemoryThresholdGiB) {
    return TRACE_LIMITS.lowMemoryMaxPixels;
  }
  return isPhoto ? TRACE_LIMITS.photoMaxPixels : TRACE_LIMITS.maxPixels;
}
