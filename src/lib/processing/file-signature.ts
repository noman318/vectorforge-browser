import type { RasterFormat } from "@/types/conversion";

export type FileKind = RasterFormat | "svg";

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((byte, i) => bytes[offset + i] === byte);
}

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const RIFF = [0x52, 0x49, 0x46, 0x46]; // "RIFF"
const WEBP = [0x57, 0x45, 0x42, 0x50]; // "WEBP" at offset 8
const BMP = [0x42, 0x4d]; // "BM"

/** Bytes inspected when looking for an `<svg` root element. */
const SVG_SNIFF_BYTES = 4096;

/**
 * SVG has no binary signature. It is recognised when the text starts with
 * markup and an `<svg` element appears near the start (after an optional XML
 * declaration, comments or doctype).
 */
function looksLikeSvg(bytes: Uint8Array): boolean {
  const text = new TextDecoder("utf-8", { fatal: false })
    .decode(bytes.subarray(0, SVG_SNIFF_BYTES))
    .replace(/^﻿/, "")
    .trimStart();
  return text.startsWith("<") && /<svg[\s>]/i.test(text);
}

/**
 * Identifies an upload from its leading bytes (AGENTS.md §4.1).
 *
 * The file name and the browser-supplied MIME type are never trusted; this is
 * the authoritative format check. Returns `null` for anything unsupported.
 */
export function detectFileKind(bytes: Uint8Array): FileKind | null {
  if (startsWith(bytes, PNG)) return "png";
  if (startsWith(bytes, JPEG)) return "jpeg";
  if (startsWith(bytes, RIFF) && startsWith(bytes, WEBP, 8)) return "webp";
  if (startsWith(bytes, BMP)) return "bmp";
  if (looksLikeSvg(bytes)) return "svg";
  return null;
}
