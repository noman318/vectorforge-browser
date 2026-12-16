/** Conversion modes (AGENTS.md §4.2). */
export const CONVERSION_MODES = ["color", "blackWhite", "photo"] as const;
export type ConversionMode = (typeof CONVERSION_MODES)[number];
