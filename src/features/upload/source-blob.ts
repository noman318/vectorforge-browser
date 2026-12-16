/**
 * Holds the current source image's blob outside the store (AGENTS.md §9: no
 * `Blob` in stores). Only one image is worked on at a time, so a new one
 * replaces the old and lets it be garbage-collected.
 */
let current: { id: string; blob: Blob } | null = null;

export function setSourceBlob(id: string, blob: Blob): void {
  current = { id, blob };
}

export function getSourceBlob(id: string): Blob | null {
  return current?.id === id ? current.blob : null;
}
