/**
 * Test images built byte by byte, so the suite needs no binary fixtures and
 * each test states exactly what it uploads.
 */
import { crc32, deflateSync } from "node:zlib";

import type { Page } from "@playwright/test";

export interface UploadFile {
  name: string;
  mimeType: string;
  buffer: Buffer;
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function ihdr(width: number, height: number): Buffer {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data[8] = 8; // bit depth
  data[9] = 6; // RGBA
  return pngChunk("IHDR", data);
}

/** A valid RGBA PNG: solid accent colour with a white square in the middle. */
export function makePng(
  width: number,
  height: number,
  extra: { textChunk?: string; trailingBytes?: string } = {},
): Buffer {
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 4); // filter byte 0 = none
    for (let x = 0; x < width; x++) {
      const inner = x > width / 4 && x < (width * 3) / 4 && y > height / 4 && y < (height * 3) / 4;
      row.set(inner ? [255, 255, 255, 255] : [35, 107, 91, 255], 1 + x * 4);
    }
    rows.push(row);
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    ihdr(width, height),
    ...(extra.textChunk ? [pngChunk("tEXt", Buffer.from(`Comment\0${extra.textChunk}`, "latin1"))] : []),
    pngChunk("IDAT", deflateSync(Buffer.concat(rows))),
    pngChunk("IEND", Buffer.alloc(0)),
    Buffer.from(extra.trailingBytes ?? "", "latin1"),
  ]);
}

/** An RGBA PNG whose pixels come from `pixel(x, y)` → `[r, g, b, a]`. */
export function makeRgbaPng(
  width: number,
  height: number,
  pixel: (x: number, y: number) => readonly [number, number, number, number],
): Buffer {
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 4);
    for (let x = 0; x < width; x++) row.set(pixel(x, y), 1 + x * 4);
    rows.push(row);
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    ihdr(width, height),
    pngChunk("IDAT", deflateSync(Buffer.concat(rows))),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * A "logo": a red disc and a blue square on a background. `noise` adds up to
 * ± that much to each background channel, like JPEG artefacts or paper grain.
 */
export function makeLogoPng(
  width: number,
  height: number,
  { background = [255, 255, 255], noise = 0 }: { background?: readonly [number, number, number]; noise?: number } = {},
): Buffer {
  let seed = 7;
  const random = () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 16) / 65536;
  const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
  return makeRgbaPng(width, height, (x, y) => {
    if ((x - width * 0.3) ** 2 + (y - height * 0.5) ** 2 < (height * 0.25) ** 2) return [200, 30, 30, 255];
    if (x > width * 0.6 && x < width * 0.85 && y > height * 0.25 && y < height * 0.75) return [30, 60, 200, 255];
    const [r, g, b] = background;
    const vary = (channel: number) => clamp(channel + (random() * 2 - 1) * noise);
    return [vary(r), vary(g), vary(b), 255];
  });
}

/** A PNG header claiming `width` × `height`, followed by data that is not an image. */
export function makeBrokenPng(width: number, height: number): Buffer {
  return Buffer.concat([
    PNG_SIGNATURE,
    ihdr(width, height),
    pngChunk("IDAT", Buffer.from("definitely not deflate data")),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/** A 24-bit bottom-up BMP in a single colour. */
export function makeBmp(width: number, height: number): Buffer {
  const rowStride = Math.ceil((width * 3) / 4) * 4;
  const pixelBytes = rowStride * height;
  const file = Buffer.alloc(54 + pixelBytes);
  file.write("BM", 0, "ascii");
  file.writeUInt32LE(file.length, 2);
  file.writeUInt32LE(54, 10); // pixel data offset
  file.writeUInt32LE(40, 14); // BITMAPINFOHEADER
  file.writeInt32LE(width, 18);
  file.writeInt32LE(height, 22);
  file.writeUInt16LE(1, 26); // planes
  file.writeUInt16LE(24, 28); // bits per pixel
  file.writeUInt32LE(pixelBytes, 34);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      file.set([91, 107, 35], 54 + y * rowStride + x * 3); // BGR
    }
  }
  return file;
}

/** JPEG or WebP produced by the browser's own canvas encoder. */
export async function makeCanvasImage(
  page: Page,
  type: "image/jpeg" | "image/webp",
  width: number,
  height: number,
): Promise<Buffer> {
  const base64 = await page.evaluate(
    ({ type, width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("No 2D context");
      context.fillStyle = "#236b5b";
      context.fillRect(0, 0, width, height);
      const dataUrl = canvas.toDataURL(type);
      if (!dataUrl.startsWith(`data:${type}`)) throw new Error(`${type} encoding unsupported`);
      return dataUrl.slice(dataUrl.indexOf(",") + 1);
    },
    { type, width, height },
  );
  return Buffer.from(base64, "base64");
}

export function pngFile(name = "logo.png", width = 40, height = 30): UploadFile {
  return { name, mimeType: "image/png", buffer: makePng(width, height) };
}

/**
 * Random noise: the slowest input for the tracer (~20 s in Photo mode at
 * 1 MP), used to test cancel and timeout while tracing really runs.
 */
export function makeNoisePng(width: number, height: number): Buffer {
  let seed = 42;
  // High bits: the low bits of this generator repeat quickly.
  const random = () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 16) & 255;
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 4);
    for (let x = 0; x < width; x++) row.set([random(), random(), random(), 255], 1 + x * 4);
    rows.push(row);
  }
  return Buffer.concat([
    PNG_SIGNATURE,
    ihdr(width, height),
    pngChunk("IDAT", deflateSync(Buffer.concat(rows), { level: 1 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}
