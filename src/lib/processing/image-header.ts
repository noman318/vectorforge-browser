import type { RasterFormat } from "@/types/conversion";

export interface ImageDimensions {
  width: number;
  height: number;
}

/**
 * Reads image dimensions from the file header without decoding pixels, so
 * oversized images are rejected before the browser allocates memory for them
 * (decompression bombs, AGENTS.md §10). Returns `null` when the header is
 * missing or malformed.
 */
export function readImageDimensions(
  bytes: Uint8Array,
  format: RasterFormat,
): ImageDimensions | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    const dimensions = READERS[format](view);
    if (!dimensions || dimensions.width <= 0 || dimensions.height <= 0) return null;
    return dimensions;
  } catch (error) {
    // DataView throws RangeError when a truncated header is read past its end.
    if (error instanceof RangeError) return null;
    throw error;
  }
}

const READERS: Record<RasterFormat, (view: DataView) => ImageDimensions | null> = {
  png: readPng,
  jpeg: readJpeg,
  webp: readWebp,
  bmp: readBmp,
};

function fourCC(view: DataView, offset: number): string {
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3),
  );
}

/** The first chunk after the signature must be IHDR (big-endian sizes). */
function readPng(view: DataView): ImageDimensions | null {
  if (fourCC(view, 12) !== "IHDR") return null;
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** Start-of-frame markers carry the dimensions (all SOFn except DHT/JPG/DAC). */
const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

/** Walks the marker segments until the first start-of-frame. */
function readJpeg(view: DataView): ImageDimensions | null {
  let offset = 2;
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) return null;
    const marker = view.getUint8(offset + 1);
    // Fill bytes before a marker.
    if (marker === 0xff) {
      offset += 1;
      continue;
    }
    // Markers without a length field: TEM, RSTn, SOI.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      offset += 2;
      continue;
    }
    // End of image or start of scan before any frame header.
    if (marker === 0xd9 || marker === 0xda) return null;
    const length = view.getUint16(offset + 2);
    if (length < 2) return null;
    if (JPEG_SOF_MARKERS.has(marker)) {
      return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
    }
    offset += 2 + length;
  }
  return null;
}

/** Handles lossy (VP8), lossless (VP8L) and extended (VP8X) WebP. */
function readWebp(view: DataView): ImageDimensions | null {
  const chunk = fourCC(view, 12);
  if (chunk === "VP8 ") {
    // Frame tag (3 bytes), then the start code 9D 01 2A.
    if (view.getUint8(23) !== 0x9d || view.getUint8(24) !== 0x01 || view.getUint8(25) !== 0x2a) {
      return null;
    }
    return {
      width: view.getUint16(26, true) & 0x3fff,
      height: view.getUint16(28, true) & 0x3fff,
    };
  }
  if (chunk === "VP8L") {
    if (view.getUint8(20) !== 0x2f) return null;
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    const uint24 = (offset: number) =>
      view.getUint8(offset) | (view.getUint8(offset + 1) << 8) | (view.getUint8(offset + 2) << 16);
    return { width: uint24(24) + 1, height: uint24(27) + 1 };
  }
  return null;
}

/**
 * BITMAPINFOHEADER and later store signed 32-bit sizes (negative height means
 * top-down rows); the old OS/2 core header stores unsigned 16-bit sizes.
 */
function readBmp(view: DataView): ImageDimensions | null {
  const infoHeaderSize = view.getUint32(14, true);
  if (infoHeaderSize === 12) {
    return { width: view.getUint16(18, true), height: view.getUint16(20, true) };
  }
  if (infoHeaderSize < 40) return null;
  return { width: view.getInt32(18, true), height: Math.abs(view.getInt32(22, true)) };
}
