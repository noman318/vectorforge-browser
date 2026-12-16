// Types for the generated `glue.js` (see scripts/sync-vtracer.mjs).

/** Loads and instantiates the WebAssembly module. Call once before tracing. */
export function init(url: URL | string): Promise<void>;

/** Vectorises raw RGBA8 pixels (`width * height * 4` bytes). Throws on invalid input. */
export function vectorize_rgba(
  data: Uint8Array,
  width: number,
  height: number,
  options: Record<string, unknown>,
): string;

/** Vectorises encoded image bytes (PNG/JPEG/GIF/BMP). Unused: we decode ourselves. */
export function vectorize_bytes(data: Uint8Array, options: Record<string, unknown>): string;
