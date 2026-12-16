import type { SvgDocument, SvgElement, TextElement } from "@/features/editor/document/model";
import { BACKGROUND_ID } from "@/features/editor/document/parse-svg";

const escapeText = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escapeAttribute = (value: string) => escapeText(value).replace(/"/g, "&quot;");

function attributeText(attrs: Record<string, string>, paint: [string, string | number | null][] = []): string {
  let text = "";
  for (const [name, value] of Object.entries(attrs)) {
    // Model fields win over leftovers of the same name (e.g. a `font-size` in em).
    if (paint.some(([paintName, paintValue]) => paintName === name && paintValue !== null)) continue;
    text += ` ${name}="${escapeAttribute(value)}"`;
  }
  for (const [name, value] of paint) {
    if (value !== null) text += ` ${name}="${escapeAttribute(String(value))}"`;
  }
  return text;
}

function textPaint(element: TextElement): [string, string | number | null][] {
  return [
    ["fill", element.fill],
    ["font-size", element.fontSize],
    ["font-family", element.fontFamily],
  ];
}

/** No whitespace is added inside text: it would change the rendered text. */
function serializeText(element: TextElement): string {
  const inner =
    element.children.length > 0 ? element.children.map(serializeText).join("") : escapeText(element.content);
  const paint = textPaint(element);
  const styled = paint.some(([, value]) => value !== null) || Object.keys(element.attrs).length > 0;
  if (element.plain && !styled) return inner;
  return `<${element.tag}${attributeText(element.attrs, paint)}>${inner}</${element.tag}>`;
}

function serializeElement(element: SvgElement): string {
  switch (element.kind) {
    case "shape":
      return `<${element.tag}${attributeText(element.attrs, [
        ["fill", element.fill],
        ["stroke", element.stroke],
      ])}/>`;
    case "text":
      return serializeText(element);
    case "group":
      return `<g${attributeText(element.attrs)}>${element.children.map(serializeElement).join("")}</g>`;
    case "raw":
      return element.markup;
  }
}

/**
 * Standalone SVG markup from the editor model, for saving and downloading.
 * The background is written as a full-size first rectangle with a known ID,
 * so parsing the markup again gives back the same document.
 */
export function serializeSvg(document: SvgDocument): string {
  const [minX = "0", minY = "0", width = "0", height = "0"] = document.viewBox.trim().split(/[\s,]+/);
  const background = document.background
    ? `<rect id="${BACKGROUND_ID}" x="${minX}" y="${minY}" width="${width}" height="${height}" fill="${document.background}"/>`
    : "";
  const root = attributeText(document.attrs, [
    ["width", document.width],
    ["height", document.height],
    ["viewBox", document.viewBox],
  ]);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"${root}>` +
    background +
    document.elements.map(serializeElement).join("") +
    "</svg>"
  );
}
