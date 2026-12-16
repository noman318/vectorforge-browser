/**
 * Zod schemas for everything read back from IndexedDB (AGENTS.md §5, rule 2).
 * Stored data may be old, from another version or corrupted, so nothing is
 * trusted until it parses.
 */
import { z } from "zod";

import { RASTER_FORMATS, STORED_IMAGE_TYPES } from "@/types/conversion";

/** Longest file name kept; longer names are cut when saving. */
export const MAX_NAME_LENGTH = 255;

const positiveInt = z.number().int().positive();

/** The re-encoded original image of a record; its bytes live in `blobs`. */
export const storedImageSchema = z.object({
  /** Key of the image in the `blobs` store. */
  blobId: z.string().min(1),
  /** Format of the uploaded file, detected from its signature. */
  format: z.enum(RASTER_FORMATS),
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
 * Record lifecycle. Phase 1 stores uploads only; conversion states are added
 * by Phase 2 (adding enum values keeps old records valid).
 */
export const CONVERSION_STATUSES = ["uploaded"] as const;

export const conversionRecordSchema = z.object({
  id: z.string().min(1),
  /** File name as uploaded, used for display and download names. */
  name: z.string().max(MAX_NAME_LENGTH),
  /** Milliseconds since the epoch. Indexed: recent lists sort by it. */
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
  status: z.enum(CONVERSION_STATUSES),
  original: storedImageSchema,
});
export type ConversionRecord = z.infer<typeof conversionRecordSchema>;

/** Entry in the `blobs` store. */
export const blobEntrySchema = z.object({
  id: z.string().min(1),
  blob: z.instanceof(Blob),
});
export type BlobEntry = z.infer<typeof blobEntrySchema>;

/**
 * Loose view of a record used only to find its blobs when deleting, so
 * records that no longer parse can still be cleaned up completely.
 */
export const recordBlobRefsSchema = z.object({
  original: z.object({ blobId: z.string() }).partial().optional(),
});
