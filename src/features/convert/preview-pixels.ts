/**
 * Holds the current background preview's pixels outside the store (up to
 * 16 MB at the black & white budget). Only one preview is shown at a time;
 * a new one replaces it.
 */
let current: { id: string; pixels: ArrayBuffer } | null = null;

export function setPreviewPixels(id: string, pixels: ArrayBuffer): void {
  current = { id, pixels };
}

export function getPreviewPixels(id: string): ArrayBuffer | null {
  return current?.id === id ? current.pixels : null;
}

export function clearPreviewPixels(): void {
  current = null;
}
