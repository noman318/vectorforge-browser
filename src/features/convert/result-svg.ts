/**
 * Holds the current result's SVG markup outside the store (it can be
 * megabytes). Only one result is shown at a time; a new one replaces it.
 */
let current: { id: string; svg: string } | null = null;

export function setResultSvg(id: string, svg: string): void {
  current = { id, svg };
}

export function getResultSvg(id: string): string | null {
  return current?.id === id ? current.svg : null;
}
