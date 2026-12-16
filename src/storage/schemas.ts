/**
 * Zod schemas for everything read back from IndexedDB (AGENTS.md §5, rule 2).
 * Stored data may be old, from another version or corrupted, so nothing is
 * trusted until it parses.
 */
import { z } from "@/lib/validation";

import { OPTION_RANGES } from "@/lib/config/limits";
import { BACKGROUND_DEFAULTS } from "@/lib/config/presets";
import { CONVERSION_MODES, LEVELS, SOURCE_FORMATS, STORED_IMAGE_TYPES } from "@/types/conversion";

/** Longest file name kept; longer names are cut when saving. */
export const MAX_NAME_LENGTH = 255;

const positiveInt = z.number().int().positive();

/** The original of a record (re-encoded raster or sanitised SVG); its bytes live in `blobs`. */
export const storedImageSchema = z.object({
  /** Key of the image in the `blobs` store. */
  blobId: z.string().min(1),
  /** Format of the uploaded file, detected from its signature. */
  format: z.enum(SOURCE_FORMATS),
  /** MIME type of the stored (re-encoded) blob. */
  mimeType: z.enum(STORED_IMAGE_TYPES),
  /** Size in pixels. */
  width: positiveInt,
  height: positiveInt,
  /** Size of the stored blob, in bytes. */
  bytes: z.number().int().nonnegative(),
  /** Size of the file the user uploaded, in bytes. */
  originalBytes: z.number().int().nonnegative(),
});
export type StoredImage = z.infer<typeof storedImageSchema>;

/**
 * Record lifecycle: `uploaded` → `converting` → `done` | `failed` |
 * `cancelled`. A record left `converting` when its tab closed is reported as
 * `interrupted` (see `listConversions`). Adding values keeps old records valid.
 */
export const CONVERSION_STATUSES = [
  "uploaded",
  "converting",
  "done",
  "failed",
  "cancelled",
  "interrupted",
] as const;
export type ConversionStatus = (typeof CONVERSION_STATUSES)[number];

export const conversionOptionsSchema = z.object({
  mode: z.enum(CONVERSION_MODES),
  colors: z.number().int().min(OPTION_RANGES.colors.min).max(OPTION_RANGES.colors.max),
  threshold: z.number().int().min(OPTION_RANGES.threshold.min).max(OPTION_RANGES.threshold.max),
  detail: z.enum(LEVELS),
  smoothness: z.enum(LEVELS),
  // Added in Phase 3; records saved earlier have neither field.
  removeBackground: z.boolean().default(BACKGROUND_DEFAULTS.removeBackground),
  backgroundTolerance: z
    .number()
    .min(OPTION_RANGES.backgroundTolerance.min)
    .max(OPTION_RANGES.backgroundTolerance.max)
    .default(BACKGROUND_DEFAULTS.backgroundTolerance),
});

/** The traced SVG of a record; its markup lives in `blobs` (`image/svg+xml`). */
export const storedResultSchema = z.object({
  blobId: z.string().min(1),
  /** Size of the SVG markup, in bytes. */
  bytes: z.number().int().nonnegative(),
  /** SVG `width`/`height` (the original image size), in pixels. */
  width: positiveInt,
  height: positiveInt,
  /** Worker time for the conversion, in milliseconds. */
  ms: z.number().nonnegative(),
});
export type StoredResult = z.infer<typeof storedResultSchema>;

/**
 * The edited SVG of a record (AGENTS.md §4.4, §4.5): the latest editor state
 * of the result (or of an opened SVG file), serialised from the editor model.
 * Its markup lives in `blobs` (`image/svg+xml`). Removed when a new result
 * replaces the one it was made from.
 */
export const storedEditsSchema = z.object({
  blobId: z.string().min(1),
  /** Size of the SVG markup, in bytes. */
  bytes: z.number().int().nonnegative(),
  /** When the edits were last saved, in milliseconds since the epoch. */
  savedAt: z.number().int().nonnegative(),
});
export type StoredEdits = z.infer<typeof storedEditsSchema>;

export const conversionRecordSchema = z.object({
  id: z.string().min(1),
  /** File name as uploaded, used for display and download names. */
  name: z.string().max(MAX_NAME_LENGTH),
  /** Milliseconds since the epoch. Indexed: recent lists sort by it. */
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  status: z.enum(CONVERSION_STATUSES),
  original: storedImageSchema,
  /** Settings of the latest conversion attempt. */
  settings: conversionOptionsSchema.optional(),
  /** The latest successful result. Kept when a later attempt fails. */
  result: storedResultSchema.optional(),
  /** Edits of the result, or of the original when it is an SVG file. Added in Phase 4. */
  edited: storedEditsSchema.optional(),
  /** User-facing reason of the latest failure. */
  errorMessage: z.string().max(500).optional(),
});
export type ConversionRecord = z.infer<typeof conversionRecordSchema>;

/**
 * Entry in the `blobs` store: the bytes and their MIME type. Bytes, not
 * `Blob`s: WebKit cannot store Blobs in IndexedDB in private (ephemeral)
 * sessions, while ArrayBuffers work everywhere.
 */
const bytesEntrySchema = z.object({
  id: z.string().min(1),
  bytes: z.instanceof(ArrayBuffer),
  type: z.string().max(100),
});
export type BlobEntry = z.infer<typeof bytesEntrySchema>;

/** Entries as read back: the current shape, or a `Blob` as written before Phase 6. */
export const blobEntrySchema = z.union([
  bytesEntrySchema,
  z.object({ id: z.string().min(1), blob: z.instanceof(Blob) }),
]);

/**
 * Loose view of a record used only to find its blobs when deleting, so
 * records that no longer parse can still be cleaned up completely.
 */
export const recordBlobRefsSchema = z.object({
  original: z.object({ blobId: z.string() }).partial().optional(),
  result: z.object({ blobId: z.string() }).partial().optional(),
  edited: z.object({ blobId: z.string() }).partial().optional(),
});
