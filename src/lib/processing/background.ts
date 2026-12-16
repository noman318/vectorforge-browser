/**
 * Background removal and transparency handling on RGBA pixels (AGENTS.md
 * §4.3). Plain TypeScript, run in the convert worker on the prepared
 * (downscaled) pixels, so the preview and the conversion see the same data.
 */

/** Alpha below this counts as transparent; at or above it as opaque. */
const ALPHA_CUTOFF = 128;

/** Largest possible RGB distance: black to white. */
const MAX_DISTANCE = Math.sqrt(3 * 255 * 255);

/** Reads one byte; callers keep `offset` in range. */
const channel = (pixels: Uint8Array, offset: number): number => pixels[offset] ?? 0;

export interface BackgroundRemoval {
  /** Share of all pixels this call made transparent, 0–1. */
  removed: number;
  /** The background colour found on the border as `#rrggbb`, or `null` if the border is transparent. */
  color: string | null;
}

/**
 * Finds the background colour: the most common colour among the opaque
 * border pixels. Colours are first grouped coarsely (4 bits per channel) so
 * JPEG noise does not split the background into many near-identical colours;
 * the most common exact colour of the largest group wins.
 */
function dominantBorderColor(pixels: Uint8Array, width: number, height: number): number | null {
  /** Coarse colour group → its size and the count of each exact colour in it. */
  const groups = new Map<number, { size: number; colors: Map<number, number> }>();
  let best: { size: number; colors: Map<number, number> } | null = null;

  const visit = (index: number) => {
    const offset = index * 4;
    if (channel(pixels, offset + 3) < ALPHA_CUTOFF) return;
    const r = channel(pixels, offset);
    const g = channel(pixels, offset + 1);
    const b = channel(pixels, offset + 2);
    const groupKey = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    let group = groups.get(groupKey);
    if (!group) groups.set(groupKey, (group = { size: 0, colors: new Map() }));
    const color = (r << 16) | (g << 8) | b;
    group.colors.set(color, (group.colors.get(color) ?? 0) + 1);
    group.size++;
    if (!best || group.size > best.size) best = group;
  };

  for (let x = 0; x < width; x++) {
    visit(x);
    if (height > 1) visit((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    visit(y * width);
    if (width > 1) visit(y * width + width - 1);
  }

  if (!best) return null;
  let color = 0;
  let count = 0;
  for (const [candidate, candidateCount] of (best as { colors: Map<number, number> }).colors) {
    if (candidateCount > count) {
      color = candidate;
      count = candidateCount;
    }
  }
  return color;
}

/**
 * Makes the background transparent: a flood fill from every border pixel
 * through pixels within `tolerance` (0–100, % of the largest colour
 * distance) of the dominant border colour. Pixels that are already
 * transparent are passed through, so background split by transparent areas
 * is still reached. Shapes not connected to the border are kept, even in
 * the background colour (letter holes, white details inside a logo).
 *
 * Mutates `pixels`.
 */
export function removeBackground(
  pixels: Uint8Array,
  width: number,
  height: number,
  tolerance: number,
): BackgroundRemoval {
  const background = dominantBorderColor(pixels, width, height);
  if (background === null) return { removed: 0, color: null };

  const br = (background >> 16) & 255;
  const bg = (background >> 8) & 255;
  const bb = background & 255;
  const limit = (Math.max(0, Math.min(100, tolerance)) / 100) * MAX_DISTANCE;
  const limitSquared = limit * limit;

  const total = width * height;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  let removed = 0;

  const passable = (index: number) => {
    const offset = index * 4;
    if (channel(pixels, offset + 3) < ALPHA_CUTOFF) return true;
    const dr = channel(pixels, offset) - br;
    const dg = channel(pixels, offset + 1) - bg;
    const db = channel(pixels, offset + 2) - bb;
    return dr * dr + dg * dg + db * db <= limitSquared;
  };
  const push = (index: number) => {
    if (visited[index] || !passable(index)) return;
    visited[index] = 1;
    queue[tail++] = index;
  };

  for (let x = 0; x < width; x++) {
    push(x);
    push((height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    push(y * width);
    push(y * width + width - 1);
  }

  while (head < tail) {
    const index = queue[head++] ?? 0;
    const offset = index * 4;
    if (channel(pixels, offset + 3) !== 0) {
      pixels[offset + 3] = 0;
      removed++;
    }
    const x = index % width;
    if (x > 0) push(index - 1);
    if (x < width - 1) push(index + 1);
    if (index >= width) push(index - width);
    if (index < total - width) push(index + width);
  }

  const hex = `#${background.toString(16).padStart(6, "0")}`;
  return { removed: removed / total, color: hex };
}

/**
 * Makes every pixel either fully transparent or fully opaque. Soft edges
 * (from downscaling or anti-aliasing) would otherwise be traced as faint
 * fringe shapes. Returns whether any pixel is transparent.
 *
 * Mutates `pixels`.
 */
export function hardenAlpha(pixels: Uint8Array): boolean {
  let transparent = false;
  for (let offset = 3; offset < pixels.length; offset += 4) {
    if (channel(pixels, offset) < ALPHA_CUTOFF) {
      pixels[offset] = 0;
      transparent = true;
    } else {
      pixels[offset] = 255;
    }
  }
  return transparent;
}

/**
 * Black & white tracing ignores alpha and would turn transparent pixels
 * (stored as black) into foreground; paint them white instead.
 *
 * Mutates `pixels`. Expects `hardenAlpha` to have run.
 */
export function flattenOntoWhite(pixels: Uint8Array): void {
  for (let offset = 0; offset < pixels.length; offset += 4) {
    if (pixels[offset + 3] === 0) {
      pixels[offset] = 255;
      pixels[offset + 1] = 255;
      pixels[offset + 2] = 255;
      pixels[offset + 3] = 255;
    }
  }
}

/**
 * Adds a transparent border of `TRANSPARENT_PADDING` pixels.
 *
 * VTracer only discards transparent pixels when enough of them lie on a few
 * sampled rows; otherwise it traces them as black shapes (measured with
 * VTracer 1.0.0: a transparent hole inside a shape came out black). A fully
 * transparent first and last row always meets its test. The SVG `viewBox`
 * is offset by the padding, so the padding never shows.
 */
export const TRANSPARENT_PADDING = 1;

export function padWithTransparency(
  pixels: Uint8Array,
  width: number,
  height: number,
): { pixels: Uint8Array; width: number; height: number } {
  const pad = TRANSPARENT_PADDING;
  const paddedWidth = width + 2 * pad;
  const paddedHeight = height + 2 * pad;
  const padded = new Uint8Array(paddedWidth * paddedHeight * 4);
  for (let y = 0; y < height; y++) {
    padded.set(
      pixels.subarray(y * width * 4, (y + 1) * width * 4),
      ((y + pad) * paddedWidth + pad) * 4,
    );
  }
  return { pixels: padded, width: paddedWidth, height: paddedHeight };
}
