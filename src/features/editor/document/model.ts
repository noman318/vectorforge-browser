/**
 * Editor document model (AGENTS.md §7).
 *
 * The editor works on this model, not on markup: SVG is parsed into it once
 * (`parse-svg.ts`) and serialised from it for saving (`serialize-svg.ts`).
 * The structure never changes after parsing — edits only change colours,
 * text and the background — so element IDs and positions are stable for
 * the lifetime of a loaded document.
 *
 * Additions to the §7 sketch, needed for real SVG files:
 *   - `attrs` on the document: root attributes such as an inherited `fill`;
 *   - `raw` elements: markup the editor does not model (`defs`, gradients,
 *     `use`, …), kept verbatim so the drawing still renders;
 *   - text runs: `<text>` may contain `<tspan>`s, so text elements nest.
 */

export interface SvgDocument {
  /** Display size (the original image size), in px. */
  width: number;
  height: number;
  /** Root `viewBox`, verbatim: `"minX minY width height"`. */
  viewBox: string;
  /** Background colour (`#rrggbb`) painted under everything; `null` = transparent. */
  background: string | null;
  /** Other root attributes (e.g. `preserveAspectRatio`, an inherited `fill`). Never edited. */
  attrs: Record<string, string>;
  /** Top-level elements, painted in order (later on top). */
  elements: SvgElement[];
}

export const SHAPE_TAGS = ["path", "rect", "circle", "ellipse", "polygon", "polyline", "line"] as const;
export type ShapeTag = (typeof SHAPE_TAGS)[number];

/**
 * Paint values are kept as written (`#f00`, `red`, `url(#g)`, `none`);
 * `null` means not set, so the value is inherited from the parent.
 */
export interface ShapeElement {
  kind: "shape";
  /** Editor ID (`e1`, `e2`, … in document order). Not the SVG `id` attribute. */
  id: string;
  tag: ShapeTag;
  /** Every other attribute, verbatim (geometry, transform, opacity, …). */
  attrs: Record<string, string>;
  fill: string | null;
  stroke: string | null;
}

export interface TextElement {
  kind: "text";
  id: string;
  tag: "text" | "tspan";
  /** Characters of this run. Empty when the element has `children`. */
  content: string;
  /** Nested runs (`<tspan>`s). Text and runs never mix: loose text becomes a `plain` run. */
  children: TextElement[];
  /**
   * Loose character data between `<tspan>`s in the file. Rendered as a
   * `<tspan>` (identical on screen) and saved as bare text again unless it
   * gained its own style.
   */
  plain: boolean;
  fill: string | null;
  /** Font size in px; `null` = inherited (or a unit the editor cannot edit, kept in `attrs`). */
  fontSize: number | null;
  /** CSS font family list; `null` = inherited. */
  fontFamily: string | null;
  attrs: Record<string, string>;
}

export interface GroupElement {
  kind: "group";
  id: string;
  /** Attributes, including any inherited `fill` / `stroke`. Never edited. */
  attrs: Record<string, string>;
  children: SvgElement[];
}

export interface RawElement {
  kind: "raw";
  id: string;
  tag: string;
  /** Sanitised markup of the whole element. */
  markup: string;
}

export type SvgElement = ShapeElement | TextElement | GroupElement | RawElement;

/** Elements whose own fill can be changed: shapes and text runs without nested runs. */
export type PaintableElement = ShapeElement | TextElement;

export const isTextLeaf = (element: SvgElement): element is TextElement =>
  element.kind === "text" && element.children.length === 0;

export const isPaintable = (element: SvgElement): element is PaintableElement =>
  element.kind === "shape" || isTextLeaf(element);
