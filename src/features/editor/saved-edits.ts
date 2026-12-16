/**
 * Saved edits waiting to be opened in the editor (a record reopened from
 * the history). Kept outside the store: SVG markup can be megabytes. Only
 * the latest reopened record's edits are kept.
 */
let pending: { key: string; svg: string } | null = null;

/** `key` is the result ID, or the source ID for SVG files (see `useEditorDocument`). */
export function setSavedEdits(key: string, svg: string): void {
  pending = { key, svg };
}

export function getSavedEdits(key: string): string | null {
  return pending?.key === key ? pending.svg : null;
}
