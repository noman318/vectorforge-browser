import { optimize, type CustomPlugin } from "svgo/browser";

import { sanitizePlugin } from "@/lib/svg/sanitize";

export interface SvgSize {
  /** Size of the traced (possibly downscaled) pixels: the `viewBox`. */
  traceWidth: number;
  traceHeight: number;
  /** Size of the original image: the SVG's `width` and `height`. */
  width: number;
  height: number;
  /** Where the traced image starts inside the traced pixels (transparent padding), in px. */
  offset: number;
}

/** Sets the root `viewBox` to the traced image and `width`/`height` to the original size. */
function dimensionsPlugin(size: SvgSize): CustomPlugin {
  return {
    name: "vectorforgeDimensions",
    fn: () => ({
      element: {
        enter(node, parentNode) {
          if (node.name !== "svg" || parentNode.type !== "root") return;
          node.attributes.viewBox = `${size.offset} ${size.offset} ${size.traceWidth} ${size.traceHeight}`;
          node.attributes.width = String(size.width);
          node.attributes.height = String(size.height);
        },
      },
    }),
  };
}

/**
 * Sanitise → optimise → set dimensions (AGENTS.md §4.2 step 3), in one SVGO
 * pass. SVGO runs each plugin over the whole tree in order, so the
 * sanitiser has finished before any optimisation plugin sees the document.
 *
 * Off for the editor (Phase 4), which needs one shape per traced region,
 * each with its own explicit fill:
 *   - `mergePaths` would join same-coloured regions into one path;
 *   - `moveElemsAttrsToGroup` would hoist a shared fill onto a `<g>`;
 *   - `removeUnknownsAndDefaults` `defaultAttrs` would drop `fill="#000"`.
 */
export function finalizeTracedSvg(markup: string, size: SvgSize): string {
  return optimize(markup, {
    multipass: false,
    plugins: [
      sanitizePlugin,
      {
        name: "preset-default",
        params: {
          overrides: {
            mergePaths: false,
            moveElemsAttrsToGroup: false,
            removeUnknownsAndDefaults: { defaultAttrs: false },
          },
        },
      },
      dimensionsPlugin(size),
    ],
  }).data;
}
