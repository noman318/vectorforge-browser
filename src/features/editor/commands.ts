/**
 * Editor commands (AGENTS.md §7): plain data with pure apply and revert.
 * Each command stores the values before and after, so undo and redo never
 * recompute anything and always give the same document.
 *
 * Builders (`recolor`, `changeFill`, …) read the current document and return
 * a command, or `null` when it would change nothing.
 */
import { normalizeColor } from "@/features/editor/document/colors";
import type { PaintableElement, SvgDocument, TextElement } from "@/features/editor/document/model";
import { findResolved, resolveElements, updateElements } from "@/features/editor/document/tree";

export type PaintProperty = "fill" | "stroke";

export interface PaintChange {
  /** Editor ID of a shape or text run. */
  id: string;
  property: PaintProperty;
  /** The element's own value (`null` = inherited) before and after. */
  before: string | null;
  after: string | null;
}

export interface TextStyle {
  fill: string | null;
  /** px; `null` = inherited. */
  fontSize: number | null;
  /** `null` = inherited. */
  fontFamily: string | null;
}

export type EditCommand =
  /** Every shape and text run drawn in `from` is drawn in `to` (fill and stroke). */
  | { type: "recolor"; from: string; to: string; changes: PaintChange[] }
  /** One element's fill. */
  | { type: "changeFill"; id: string; before: string | null; after: string | null }
  | { type: "changeText"; id: string; before: string; after: string }
  | { type: "changeTextStyle"; id: string; before: TextStyle; after: TextStyle }
  /** `null` = transparent. */
  | { type: "setBackground"; before: string | null; after: string | null };

type Direction = "after" | "before";

function applyPaint(document: SvgDocument, changes: PaintChange[], direction: Direction): SvgDocument {
  const byId = new Map<string, PaintChange[]>();
  for (const change of changes) byId.set(change.id, [...(byId.get(change.id) ?? []), change]);
  const updates = new Map<string, (element: PaintableElement) => PaintableElement>();
  for (const [id, elementChanges] of byId) {
    updates.set(id, (element) => {
      const next = { ...element };
      for (const change of elementChanges) {
        const value = change[direction];
        if (change.property === "fill") next.fill = value;
        else if (next.kind === "shape") next.stroke = value;
      }
      return next;
    });
  }
  return { ...document, elements: updateElements(document.elements, updates) };
}

function updateText(document: SvgDocument, id: string, change: (element: TextElement) => TextElement): SvgDocument {
  const updates = new Map([
    [id, (element: PaintableElement) => (element.kind === "text" ? change(element) : element)],
  ]);
  return { ...document, elements: updateElements(document.elements, updates) };
}

function run(document: SvgDocument, command: EditCommand, direction: Direction): SvgDocument {
  switch (command.type) {
    case "recolor":
      return applyPaint(document, command.changes, direction);
    case "changeFill":
      return applyPaint(
        document,
        [{ id: command.id, property: "fill", before: command.before, after: command.after }],
        direction,
      );
    case "changeText":
      return updateText(document, command.id, (element) => ({ ...element, content: command[direction] }));
    case "changeTextStyle":
      return updateText(document, command.id, (element) => ({ ...element, ...command[direction] }));
    case "setBackground":
      return { ...document, background: command[direction] };
  }
}

export const applyCommand = (document: SvgDocument, command: EditCommand) => run(document, command, "after");
export const revertCommand = (document: SvgDocument, command: EditCommand) => run(document, command, "before");

/** Recolours everything drawn in `from` (fill or stroke) to `to`. Both `#rrggbb`. */
export function recolor(document: SvgDocument, from: string, to: string): EditCommand | null {
  if (from === to) return null;
  const changes: PaintChange[] = [];
  for (const { element, fill, stroke } of resolveElements(document)) {
    if (fill === from) changes.push({ id: element.id, property: "fill", before: element.fill, after: to });
    if (stroke === from && element.kind === "shape") {
      changes.push({ id: element.id, property: "stroke", before: element.stroke, after: to });
    }
  }
  return changes.length > 0 ? { type: "recolor", from, to, changes } : null;
}

/** Sets one shape's or text run's own fill. */
export function changeFill(document: SvgDocument, id: string, fill: string): EditCommand | null {
  const resolved = findResolved(document, id);
  if (!resolved || normalizeColor(resolved.element.fill) === fill) return null;
  return { type: "changeFill", id, before: resolved.element.fill, after: fill };
}

export function changeText(document: SvgDocument, id: string, content: string): EditCommand | null {
  const element = findResolved(document, id)?.element;
  if (element?.kind !== "text" || element.content === content) return null;
  return { type: "changeText", id, before: element.content, after: content };
}

export function changeTextStyle(document: SvgDocument, id: string, style: Partial<TextStyle>): EditCommand | null {
  const element = findResolved(document, id)?.element;
  if (element?.kind !== "text") return null;
  const before: TextStyle = { fill: element.fill, fontSize: element.fontSize, fontFamily: element.fontFamily };
  const after: TextStyle = { ...before, ...style };
  if (after.fill === before.fill && after.fontSize === before.fontSize && after.fontFamily === before.fontFamily) {
    return null;
  }
  return { type: "changeTextStyle", id, before, after };
}

export function setBackground(document: SvgDocument, color: string | null): EditCommand | null {
  if (document.background === color) return null;
  return { type: "setBackground", before: document.background, after: color };
}
