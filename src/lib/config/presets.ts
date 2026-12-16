/**
 * Conversion presets and the mapping from the three basic settings to
 * VTracer parameters (AGENTS.md §4.2).
 */
import type { VtracerOptions } from "@/lib/processing/vtracer";
import type { ConversionMode, ConversionOptions, Level } from "@/types/conversion";

export interface ModePreset {
  label: string;
  /** Short hint shown under the mode picker. */
  hint: string;
  options: ConversionOptions;
}

/**
 * Background removal starts off. A tolerance of 15 % removes plain and
 * JPEG-noisy backgrounds but keeps anti-aliased edges of the subject.
 */
export const BACKGROUND_DEFAULTS = { removeBackground: false, backgroundTolerance: 15 } as const;

/** Starting settings for each mode. */
export const MODE_PRESETS: Record<ConversionMode, ModePreset> = {
  color: {
    label: "Colour",
    hint: "Logos, illustrations and general images.",
    options: { mode: "color", colors: 8, threshold: 128, detail: "medium", smoothness: "medium", ...BACKGROUND_DEFAULTS },
  },
  blackWhite: {
    label: "Black & white",
    hint: "Line art, signatures and sketches.",
    options: { mode: "blackWhite", colors: 2, threshold: 128, detail: "medium", smoothness: "medium", ...BACKGROUND_DEFAULTS },
  },
  photo: {
    label: "Photo",
    hint: "An artistic approximation of a photograph, not an exact copy.",
    options: { mode: "photo", colors: 16, threshold: 128, detail: "low", smoothness: "medium", ...BACKGROUND_DEFAULTS },
  },
};

/** Detail: how small a patch may be before it is dropped, and path precision. */
const DETAIL: Record<Level, Pick<VtracerOptions, "filterSpeckle" | "pathPrecision">> = {
  low: { filterSpeckle: 10, pathPrecision: 1 },
  medium: { filterSpeckle: 4, pathPrecision: 2 },
  high: { filterSpeckle: 1, pathPrecision: 3 },
};

/** Smoothness: corner detection, segment length and curve simplification. */
const SMOOTHNESS: Record<Level, Pick<VtracerOptions, "cornerThreshold" | "lengthThreshold" | "simplify">> = {
  low: { cornerThreshold: 30, lengthThreshold: 3.5 },
  medium: { cornerThreshold: 60, lengthThreshold: 4 },
  high: { cornerThreshold: 90, lengthThreshold: 6, simplify: 1.5 },
};

const VTRACER_PRESET: Record<ConversionMode, VtracerOptions["preset"]> = {
  color: "poster",
  blackWhite: "bw",
  photo: "photo",
};

export function toVtracerOptions(options: ConversionOptions): VtracerOptions {
  return {
    preset: VTRACER_PRESET[options.mode],
    mode: "spline",
    ...(options.mode === "blackWhite"
      ? { binaryThreshold: options.threshold }
      : { maxColors: options.colors }),
    ...DETAIL[options.detail],
    ...SMOOTHNESS[options.smoothness],
  };
}
