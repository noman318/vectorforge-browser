import {
  SHAPE_TAGS,
  type ShapeTag,
  type SvgDocument,
  type SvgElement,
  type TextElement,
} from "@/features/editor/document/model";
import { normalizeColor } from "@/features/editor/document/colors";
import { purifySvgElement } from "@/lib/svg/purify";

export class SvgParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SvgParseError";
  }
}

const SVG_NS = "http://www.w3.org/2000/svg";

/** ID of the rectangle the editor writes for the document background (see `serialize-svg.ts`). */
export const BACKGROUND_ID = "vf-background";

const isShapeTag = (tag: string): tag is ShapeTag => (SHAPE_TAGS as readonly string[]).includes(tag);

/**
 * Attributes of `element`, with inline `style` declarations folded in as
 * attributes. A declaration overrides the attribute of the same name, as in
 * CSS; the sanitiser only keeps style properties that are also SVG
 * presentation attributes, so this never changes how the drawing looks.
 */
function readAttributes(element: Element): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const { name, value } of Array.from(element.attributes)) {
    if (name === "style" || name === "xmlns" || name.startsWith("xmlns:")) continue;
    attrs[name] = value;
  }
  for (const declaration of (element.getAttribute("style") ?? "").split(";")) {
    const separator = declaration.indexOf(":");
    if (separator === -1) continue;
    const name = declaration.slice(0, separator).trim().toLowerCase();
    const value = declaration.slice(separator + 1).replace(/!important/i, "").trim();
    if (name && value) attrs[name] = value;
  }
  return attrs;
}

/** Removes `name` from `attrs` and returns its value, or `null`. */
function take(attrs: Record<string, string>, name: string): string | null {
  const value = attrs[name];
  delete attrs[name];
  return value ?? null;
}

/** A plain number or px length; other units are left to the browser. */
export function parsePx(value: string | null | undefined): number | null {
  const match = /^\s*(\d+(?:\.\d+)?|\.\d+)\s*(px)?\s*$/i.exec(value ?? "");
  if (!match) return null;
  const size = Number(match[1]);
  return size > 0 ? size : null;
}

/** Parses sanitised SVG markup into the editor model. Runs on the main thread (DOM parser). */
export function parseSvgDocument(markup: string): SvgDocument {
  const root = purifySvgElement(markup);
  if (!root) throw new SvgParseError("The SVG could not be read.");

  let nextId = 1;
  const newId = () => `e${nextId++}`;

  const textNodes = (element: Element) =>
    Array.from(element.childNodes)
      .filter((node) => node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE)
      .map((node) => node.nodeValue ?? "")
      .join("");

  function parseText(element: Element, tag: TextElement["tag"]): TextElement {
    const attrs = readAttributes(element);
    const fill = take(attrs, "fill");
    const fontFamily = take(attrs, "font-family");
    const fontSize = parsePx(attrs["font-size"]);
    if (fontSize !== null) delete attrs["font-size"];
    const base = { kind: "text", id: newId(), tag, plain: false, fill, fontSize, fontFamily, attrs } as const;

    const hasRuns = Array.from(element.children).some((child) => child.localName === "tspan");
    if (!hasRuns) return { ...base, content: textNodes(element), children: [] };

    const children: TextElement[] = [];
    for (const node of Array.from(element.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
        const content = node.nodeValue ?? "";
        if (content) {
          children.push({
            kind: "text",
            id: newId(),
            tag: "tspan",
            content,
            children: [],
            plain: true,
            fill: null,
            fontSize: null,
            fontFamily: null,
            attrs: {},
          });
        }
      } else if (node instanceof Element && node.localName === "tspan") {
        children.push(parseText(node, "tspan"));
      }
      // Anything else inside text (`title`, `desc`) is dropped: it is never drawn.
    }
    return { ...base, content: "", children };
  }

  function parseChildren(parent: Element): SvgElement[] {
    const elements: SvgElement[] = [];
    for (const element of Array.from(parent.children)) {
      if (element.namespaceURI !== SVG_NS) continue;
      const tag = element.localName;
      if (tag === "g") {
        elements.push({ kind: "group", id: newId(), attrs: readAttributes(element), children: parseChildren(element) });
      } else if (isShapeTag(tag)) {
        const attrs = readAttributes(element);
        const fill = take(attrs, "fill");
        const stroke = take(attrs, "stroke");
        elements.push({ kind: "shape", id: newId(), tag, attrs, fill, stroke });
      } else if (tag === "text") {
        elements.push(parseText(element, "text"));
      } else {
        elements.push({
          kind: "raw",
          id: newId(),
          tag,
          markup: new XMLSerializer().serializeToString(element),
        });
      }
    }
    return elements;
  }

  // A background written by the editor is the first child; read it back as the background.
  let background: string | null = null;
  const first = root.firstElementChild;
  if (first?.localName === "rect" && first.getAttribute("id") === BACKGROUND_ID) {
    background = normalizeColor(first.getAttribute("fill"));
    if (background) first.remove();
  }

  const attrs = readAttributes(root);
  const width = parsePx(take(attrs, "width"));
  const height = parsePx(take(attrs, "height"));
  let viewBox = take(attrs, "viewBox") ?? take(attrs, "viewbox");
  const [, , boxWidth = 0, boxHeight = 0] = (viewBox ?? "").trim().split(/[\s,]+/).map(Number);
  if (!(boxWidth > 0 && boxHeight > 0)) viewBox = null;
  if (!viewBox && width !== null && height !== null) viewBox = `0 0 ${width} ${height}`;
  if (!viewBox) throw new SvgParseError("The SVG has no usable size.");

  return {
    width: width ?? boxWidth,
    height: height ?? boxHeight,
    viewBox,
    background,
    attrs,
    elements: parseChildren(root),
  };
}
