/** Conversion modes (AGENTS.md §4.2). */
export const CONVERSION_MODES = ["color", "blackWhite", "photo"] as const;
export type ConversionMode = (typeof CONVERSION_MODES)[number];

/** Raster formats accepted for upload (AGENTS.md §4.1). */
export const RASTER_FORMATS = ["png", "jpeg", "webp", "bmp"] as const;
export type RasterFormat = (typeof RASTER_FORMATS)[number];

/** Formats an upload may have: rasters to trace, or SVG files opened for editing (§4.1). */
export const SOURCE_FORMATS = [...RASTER_FORMATS, "svg"] as const;
export type SourceFormat = (typeof SOURCE_FORMATS)[number];

/**
 * MIME types of the originals kept in storage. JPEG uploads stay JPEG
 * (photos would grow several times as PNG); other rasters become PNG; SVG
 * files are stored sanitised.
 */
export const STORED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/svg+xml"] as const;
export type StoredImageType = (typeof STORED_IMAGE_TYPES)[number];

/** Three-step level used by the Detail and Smoothness settings (AGENTS.md §4.2). */
export const LEVELS = ["low", "medium", "high"] as const;
export type Level = (typeof LEVELS)[number];

/** Settings for one conversion. Ranges: `OPTION_RANGES` in `src/lib/config/limits.ts`. */
export interface ConversionOptions {
  mode: ConversionMode;
  /** Colours in the result, 2–32. Used by Colour and Photo. */
  colors: number;
  /** Black & white cut-off, 0–255: darker pixels become black. */
  threshold: number;
  detail: Level;
  smoothness: Level;
  /** Remove the background before tracing (AGENTS.md §4.3). */
  removeBackground: boolean;
  /** How far a colour may differ from the background colour and still be removed, 0–100 (%). */
  backgroundTolerance: number;
}

/** Worker stages, in order (AGENTS.md §6). */
export const CONVERSION_STAGES = ["preparing", "tracing", "optimizing"] as const;
export type ConversionStage = (typeof CONVERSION_STAGES)[number];

/** Why a conversion failed inside the worker. */
export const CONVERSION_ERROR_CODES = [
  "decode-failed",
  "engine-load-failed",
  "trace-failed",
  "empty-result",
  "optimize-failed",
  "failed",
] as const;
export type ConversionErrorCode = (typeof CONVERSION_ERROR_CODES)[number];
