/**
 * Counts drawn shapes in SVG markup; a result without any is an empty
 * conversion. Kept apart from `finalize.ts` so the main thread can use it
 * without bundling SVGO.
 */
export function countShapes(svg: string): number {
  return svg.match(/<(path|rect|circle|ellipse|polygon|polyline|line)\b/g)?.length ?? 0;
}
