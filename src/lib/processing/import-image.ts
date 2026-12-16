import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { formatDimensions } from "@/lib/format";
import { detectFileKind } from "@/lib/processing/file-signature";
import { readImageDimensions } from "@/lib/processing/image-header";
import { isPngIntact } from "@/lib/processing/png-integrity";
import { UploadError } from "@/lib/processing/upload-error";
import type { SourceFormat, StoredImageType } from "@/types/conversion";

export interface ImportedImage {
  /** Format detected from the file's signature bytes. */
  format: SourceFormat;
  /** Decoded size in pixels, after applying any EXIF orientation; for SVG the display size. */
  width: number;
  height: number;
  /** Re-encoded image (decoded pixels only, no metadata or trailing data), or sanitised SVG. */
  blob: Blob;
  mimeType: StoredImageType;
  /** Size of the file the user picked, in bytes. */
  originalBytes: number;
}

/** JPEG quality for re-encoding JPEG uploads (0–1). */
const JPEG_QUALITY = 0.92;

const MB = 1024 * 1024;

/**
 * Validates and re-encodes an uploaded raster image, or sanitises an SVG
 * file opened for editing (AGENTS.md §4.1, §10). Runs in the import worker;
 * uses only worker-safe APIs.
 *
 * Order matters: the cheap checks (size, signature, header dimensions) run
 * before any decoding so oversized or hostile files are rejected without
 * allocating pixel memory.
 *
 * @throws UploadError
 */
export async function importImage(file: Blob): Promise<ImportedImage> {
  if (file.size === 0) {
    throw new UploadError("empty-file", "This file is empty.");
  }
  if (file.size > UPLOAD_LIMITS.maxFileSizeBytes) {
    throw new UploadError(
      "file-too-large",
      `This file is larger than ${UPLOAD_LIMITS.maxFileSizeBytes / MB} MB.`,
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = detectFileKind(bytes);
  if (kind === "svg") {
    if (file.size > UPLOAD_LIMITS.maxSvgBytes) {
      throw new UploadError(
        "file-too-large",
        `SVG files can be up to ${UPLOAD_LIMITS.maxSvgBytes / MB} MB.`,
      );
    }
    // SVGO is only needed for SVG files; load it on demand.
    const { importSvg } = await import("@/lib/svg/import-svg");
    const { svg, width, height } = importSvg(bytes);
    const mimeType = "image/svg+xml";
    const blob = new Blob([svg], { type: mimeType });
    return { format: "svg", width, height, blob, mimeType, originalBytes: file.size };
  }
  if (kind === null) {
    throw new UploadError(
      "unsupported-format",
      "This file type is not supported. Upload a PNG, JPEG, WebP, BMP or SVG file.",
    );
  }
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") {
    throw new UploadError(
      "unsupported-browser",
      "This browser cannot process images in the background. Use a current version of Chrome, Edge, Firefox or Safari.",
    );
  }

  const header = readImageDimensions(bytes, kind);
  if (!header) {
    throw new UploadError("corrupt-image", "This image is damaged and cannot be read.");
  }
  if (header.width > UPLOAD_LIMITS.maxWidthPx || header.height > UPLOAD_LIMITS.maxHeightPx) {
    throw new UploadError(
      "dimensions-too-large",
      `This image is ${formatDimensions(header.width, header.height)}. The maximum is ${formatDimensions(UPLOAD_LIMITS.maxWidthPx, UPLOAD_LIMITS.maxHeightPx)}.`,
    );
  }
  if (kind === "png" && !(await isPngIntact(bytes))) {
    throw new UploadError("corrupt-image", "This image is damaged and cannot be read.");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes]), { imageOrientation: "from-image" });
  } catch {
    throw new UploadError("corrupt-image", "This image is damaged and cannot be read.");
  }

  try {
    // EXIF orientation may swap width and height; anything else means the
    // header lied about the content.
    const { width, height } = bitmap;
    const sameSize = width === header.width && height === header.height;
    const rotated = width === header.height && height === header.width;
    if (!sameSize && !rotated) {
      throw new UploadError("corrupt-image", "This image is damaged and cannot be read.");
    }

    const mimeType = kind === "jpeg" ? "image/jpeg" : "image/png";
    const blob = await reencode(bitmap, mimeType);
    return { format: kind, width, height, blob, mimeType, originalBytes: file.size };
  } finally {
    bitmap.close();
  }
}

/** Draws the decoded pixels onto a fresh canvas and encodes them again. */
async function reencode(bitmap: ImageBitmap, mimeType: Exclude<StoredImageType, "image/svg+xml">): Promise<Blob> {
  const tooLarge = new UploadError(
    "too-large-for-browser",
    "This browser cannot process an image this large. Try a smaller image.",
  );
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    // Browsers return no context when the canvas exceeds their size limit.
    if (!context) throw tooLarge;
    context.drawImage(bitmap, 0, 0);
    return await canvas.convertToBlob(
      mimeType === "image/jpeg" ? { type: mimeType, quality: JPEG_QUALITY } : { type: mimeType },
    );
  } catch (error) {
    if (error instanceof UploadError) throw error;
    throw tooLarge;
  }
}
