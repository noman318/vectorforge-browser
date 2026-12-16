/**
 * Pure helpers over the editor model: lookups, inherited paint and text
 * style, the palette and immutable updates.
 */
import { normalizeColor } from "@/features/editor/document/colors";
import {
  isPaintable,
  type PaintableElement,
  type SvgDocument,
  type SvgElement,
  type TextElement,
} from "@/features/editor/document/model";
import { parsePx } from "@/features/editor/document/parse-svg";

/** Browser defaults when nothing sets a value. */
const DEFAULT_FILL = "#000000";
const DEFAULT_FONT_SIZE = 16;
const DEFAULT_FONT_FAMILY = "serif";

/** Inherited values at some point in the tree. */
interface Inherited {
  fill: string | null;
  stroke: string | null;
  fontSize: number;
  fontFamily: string;
}

/** A paintable element with the values it actually renders with. */
export interface ResolvedElement {
  element: PaintableElement;
  /** Effective fill and stroke as `#rrggbb`, or `null` when not a plain colour (`none`, gradient, …). */
  fill: string | null;
  stroke: string | null;
  /** Effective font size in px and family (text only; defaults for shapes). */
  fontSize: number;
  fontFamily: string;
}

/** `inherit` and missing values take the parent's. */
const own = (value: string | null | undefined, parent: string | null): string | null =>
  value === null || value === undefined || value.trim() === "inherit" ? parent : value;

function inheritFrom(parent: Inherited, attrs: Record<string, string>): Inherited {
  return {
    fill: own(attrs.fill, parent.fill),
    stroke: own(attrs.stroke, parent.stroke),
    fontSize: parsePx(attrs["font-size"]) ?? parent.fontSize,
    fontFamily: attrs["font-family"] ?? parent.fontFamily,
  };
}

const resolvedCache = new WeakMap<SvgDocument, ResolvedElement[]>();

/**
 * Every paintable element in document order with its effective paint and
 * text style. Cached per document object (documents are immutable).
 */
export function resolveElements(document: SvgDocument): ResolvedElement[] {
  const cached = resolvedCache.get(document);
  if (cached) return cached;

  const resolved: ResolvedElement[] = [];
  const visit = (element: SvgElement, parent: Inherited) => {
    if (element.kind === "raw") return;
    if (element.kind === "group") {
      const inherited = inheritFrom(parent, element.attrs);
      for (const child of element.children) visit(child, inherited);
      return;
    }
    const base = inheritFrom(parent, element.attrs);
    const inherited: Inherited = {
      fill: own(element.fill, base.fill),
      stroke: element.kind === "shape" ? own(element.stroke, base.stroke) : base.stroke,
      fontSize: element.kind === "text" ? (element.fontSize ?? base.fontSize) : base.fontSize,
      fontFamily: element.kind === "text" ? (element.fontFamily ?? base.fontFamily) : base.fontFamily,
    };
    if (element.kind === "text" && element.children.length > 0) {
      for (const child of element.children) visit(child, inherited);
      return;
    }
    resolved.push({
      element,
      fill: normalizeColor(inherited.fill),
      stroke: normalizeColor(inherited.stroke),
      fontSize: inherited.fontSize,
      fontFamily: inherited.fontFamily,
    });
  };

  const rootInherited = inheritFrom(
    { fill: DEFAULT_FILL, stroke: null, fontSize: DEFAULT_FONT_SIZE, fontFamily: DEFAULT_FONT_FAMILY },
    document.attrs,
  );
  for (const element of document.elements) visit(element, rootInherited);
  resolvedCache.set(document, resolved);
  return resolved;
}

const byIdCache = new WeakMap<SvgDocument, Map<string, ResolvedElement>>();

/** The paintable element with `id` and its effective values, or `null`. */
export function findResolved(document: SvgDocument, id: string): ResolvedElement | null {
  let byId = byIdCache.get(document);
  if (!byId) {
    byId = new Map(resolveElements(document).map((entry) => [entry.element.id, entry]));
    byIdCache.set(document, byId);
  }
  return byId.get(id) ?? null;
}

export interface PaletteEntry {
  /** `#rrggbb`. */
  color: string;
  /** Number of shapes and text runs that use the colour as fill or stroke. */
  count: number;
}

/** Colours used in the document, most used first (AGENTS.md §4.4). */
export function paletteOf(document: SvgDocument): PaletteEntry[] {
  const counts = new Map<string, number>();
  for (const { fill, stroke } of resolveElements(document)) {
    for (const color of new Set([fill, stroke])) {
      if (color) counts.set(color, (counts.get(color) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([color, count]) => ({ color, count }))
    .sort((a, b) => b.count - a.count || a.color.localeCompare(b.color));
}

/** Text runs with visible characters, in document order: what the text panel lists (§4.5). */
export function editableTexts(document: SvgDocument): (ResolvedElement & { element: TextElement })[] {
  return resolveElements(document).filter(
    (entry): entry is ResolvedElement & { element: TextElement } =>
      entry.element.kind === "text" && entry.element.content.trim() !== "",
  );
}

/**
 * Returns `elements` with the paintable elements in `updates` replaced.
 * Unchanged branches keep their identity, so React re-renders only what
 * changed.
 */
export function updateElements(
  elements: SvgElement[],
  updates: Map<string, (element: PaintableElement) => PaintableElement>,
): SvgElement[] {
  let changed = false;
  const next = elements.map((element) => {
    let result: SvgElement = element;
    const update = updates.get(element.id);
    if (update && isPaintable(element)) {
      result = update(element);
    } else if (element.kind === "group" || (element.kind === "text" && element.children.length > 0)) {
      const children = updateElements(element.children, updates);
      if (children !== element.children) {
        result =
          element.kind === "group"
            ? { ...element, children }
            : { ...element, children: children as TextElement[] };
      }
    }
    if (result !== element) changed = true;
    return result;
  });
  return changed ? next : elements;
}
