/** Conversion modes (AGENTS.md §4.2). */
export const CONVERSION_MODES = ["color", "blackWhite", "photo"] as const;
export type ConversionMode = (typeof CONVERSION_MODES)[number];

/** Raster formats accepted for upload (AGENTS.md §4.1). */
export const RASTER_FORMATS = ["png", "jpeg", "webp", "bmp"] as const;
export type RasterFormat = (typeof RASTER_FORMATS)[number];

/**
 * MIME types of the re-encoded originals kept in storage. JPEG uploads stay
 * JPEG (photos would grow several times as PNG); everything else becomes PNG.
 */
export const STORED_IMAGE_TYPES = ["image/png", "image/jpeg"] as const;
export type StoredImageType = (typeof STORED_IMAGE_TYPES)[number];
