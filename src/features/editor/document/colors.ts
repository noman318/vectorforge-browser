/**
 * Colour normalisation for the palette and the colour pickers. Every
 * opaque colour becomes `#rrggbb`; anything that is not a plain opaque
 * colour (`none`, gradients, `currentColor`, translucent colours) is `null`
 * and stays out of the palette.
 */

const HEX = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const RGB = /^rgba?\(\s*([\d.]+%?)[\s,]+([\d.]+%?)[\s,]+([\d.]+%?)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/i;

/** `#rrggbb` as typed into colour fields. */
export const HEX_COLOR = /^#[0-9a-f]{6}$/;

const cache = new Map<string, string | null>();
let probe: CanvasRenderingContext2D | null | undefined;

const toHex = (channels: number[]) =>
  `#${channels.map((value) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0")).join("")}`;

function parseChannel(value: string, scale: number): number {
  return value.endsWith("%") ? (Number.parseFloat(value) / 100) * scale : Number.parseFloat(value);
}

function fromHex(hex: string): string | null {
  const digits = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join("") : hex;
  if (digits.length === 8 && digits.slice(6) !== "ff") return null;
  return `#${digits.slice(0, 6)}`;
}

/** Named colours (`red`, `rebeccapurple`, …) through the browser's own CSS parser. */
function fromName(name: string): string | null {
  if (probe === undefined) {
    probe = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  }
  if (!probe) return null;
  // An unknown name leaves the previous value; two different sentinels tell it apart.
  probe.fillStyle = "#000001";
  probe.fillStyle = name;
  const first = probe.fillStyle;
  probe.fillStyle = "#000002";
  probe.fillStyle = name;
  if (first !== probe.fillStyle) return null;
  return HEX_COLOR.test(first) ? first : null;
}

function normalize(value: string): string | null {
  const hex = HEX.exec(value);
  if (hex) return fromHex((hex[1] ?? "").toLowerCase());
  const rgb = RGB.exec(value);
  if (rgb) {
    const alpha = rgb[4] === undefined ? 1 : parseChannel(rgb[4], 1);
    if (alpha < 1) return null;
    return toHex([rgb[1], rgb[2], rgb[3]].map((channel) => parseChannel(channel ?? "0", 255)));
  }
  if (/^[a-z]+$/i.test(value) && !/^(none|transparent|currentcolor|inherit|initial|unset)$/i.test(value)) {
    return fromName(value.toLowerCase());
  }
  return null;
}

/** `#rrggbb` for an opaque colour, otherwise `null`. Results are cached. */
export function normalizeColor(value: string | null | undefined): string | null {
  if (!value) return null;
  const key = value.trim();
  let result = cache.get(key);
  if (result === undefined) {
    result = normalize(key);
    cache.set(key, result);
  }
  return result;
}
