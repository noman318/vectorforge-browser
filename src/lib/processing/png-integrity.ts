/**
 * Checks that a PNG's chunk structure is complete and its image data
 * inflates. Browsers disagree on damaged PNGs: Chromium rejects undecodable
 * image data, Firefox renders it as blank pixels. Checking here gives every
 * browser the same "damaged image" answer.
 *
 * Expects the PNG signature to have been verified already.
 */
export async function isPngIntact(bytes: Uint8Array): Promise<boolean> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const imageData: Uint8Array[] = [];
  let offset = 8;
  let ended = false;

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const dataStart = offset + 8;
    const next = dataStart + length + 4; // data + CRC
    if (next > bytes.length) return false;
    if (type === "IDAT") imageData.push(bytes.subarray(dataStart, dataStart + length));
    if (type === "IEND") {
      ended = true;
      break;
    }
    offset = next;
  }
  if (!ended || imageData.length === 0) return false;

  // IDAT chunks together form one zlib stream ("deflate" in DecompressionStream).
  try {
    const reader = new Blob(imageData as BlobPart[])
      .stream()
      .pipeThrough(new DecompressionStream("deflate"))
      .getReader();
    while (!(await reader.read()).done) {
      // Discard the output; only whether it inflates matters.
    }
    return true;
  } catch {
    return false;
  }
}
