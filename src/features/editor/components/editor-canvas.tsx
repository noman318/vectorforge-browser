"use client";

import { createElement, memo, useLayoutEffect, useRef, type MouseEvent } from "react";
import { useShallow } from "zustand/react/shallow";

import { CHECKERBOARD } from "@/features/convert/components/preview-card";
import { isPaintable, type SvgElement, type TextElement } from "@/features/editor/document/model";
import { findResolved } from "@/features/editor/document/tree";
import { useEditorStore } from "@/store/editor-store";

/** SVG attribute names that React spells differently; others are camel-cased. */
const REACT_NAMES: Record<string, string> = {
  class: "className",
  "xlink:href": "xlinkHref",
  "xml:space": "xmlSpace",
};

const camelCase = (name: string) => name.replace(/[-:]([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** Attributes come from sanitised markup; only their names are adapted for React. */
function reactProps(attrs: Record<string, string>): Record<string, string> {
  const props: Record<string, string> = {};
  for (const [name, value] of Object.entries(attrs)) props[REACT_NAMES[name] ?? camelCase(name)] = value;
  return props;
}

function textProps(element: TextElement) {
  return {
    ...reactProps(element.attrs),
    fill: element.fill ?? undefined,
    fontSize: element.fontSize ?? undefined,
    fontFamily: element.fontFamily ?? undefined,
    "data-vf-id": element.id,
  };
}

/**
 * One model element. Memoised on the element object: the model is updated
 * immutably, so an edit re-renders only the elements it changed (and their
 * ancestors), not thousands of traced paths.
 */
const ElementView = memo(function ElementView({ element }: { element: SvgElement }) {
  switch (element.kind) {
    case "shape":
      return createElement(element.tag, {
        ...reactProps(element.attrs),
        fill: element.fill ?? undefined,
        stroke: element.stroke ?? undefined,
        "data-vf-id": element.id,
      });
    case "text":
      // Loose text renders as a <tspan> too: it looks the same and can be clicked.
      return createElement(
        element.tag,
        textProps(element),
        element.children.length > 0
          ? element.children.map((child) => <ElementView key={child.id} element={child} />)
          : element.content,
      );
    case "group":
      return (
        <g {...reactProps(element.attrs)}>
          {element.children.map((child) => (
            <ElementView key={child.id} element={child} />
          ))}
        </g>
      );
    case "raw":
      // Markup the editor does not model (defs, gradients, <use>), purified when parsed.
      return <g data-vf-raw="" dangerouslySetInnerHTML={{ __html: element.markup }} />;
  }
});

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Bounding box of `element` in the root's user units (the `viewBox`), transforms included. */
function boxInRoot(svg: SVGSVGElement, element: SVGGraphicsElement): Box | null {
  const toRoot = svg.getScreenCTM()?.inverse().multiply(element.getScreenCTM() ?? new DOMMatrix());
  if (!toRoot) return null;
  let box: DOMRect;
  try {
    box = element.getBBox();
  } catch {
    // Firefox throws for elements that are not rendered (e.g. `display="none"`).
    return null;
  }
  const corners = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x, box.y + box.height],
    [box.x + box.width, box.y + box.height],
  ].map(([x = 0, y = 0]) => new DOMPoint(x, y).matrixTransform(toRoot));
  const xs = corners.map((point) => point.x);
  const ys = corners.map((point) => point.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

interface EditorCanvasProps {
  /** Accessible name of the drawing. */
  label: string;
  /** Dimmed and not clickable (e.g. while a new conversion runs). */
  disabled?: boolean;
}

/**
 * The editable SVG, rendered inline from the editor model (AGENTS.md §4.4).
 * Clicking a shape or a piece of text selects it.
 */
export function EditorCanvas({ label, disabled = false }: EditorCanvasProps) {
  const { document, selectedId, select } = useEditorStore(
    useShallow((state) => ({ document: state.document, selectedId: state.selectedId, select: state.select })),
  );
  const svgRef = useRef<SVGSVGElement>(null);
  const overlayRef = useRef<SVGGElement>(null);

  // Outline the selected element after it rendered: its geometry is only
  // known to the browser, so the overlay is positioned directly.
  useLayoutEffect(() => {
    const svg = svgRef.current;
    const overlay = overlayRef.current;
    if (!svg || !overlay) return;
    const target = selectedId ? svg.querySelector(`[data-vf-id="${selectedId}"]`) : null;
    const box = target instanceof SVGGraphicsElement ? boxInRoot(svg, target) : null;
    overlay.setAttribute("visibility", box ? "visible" : "hidden");
    if (!box) return;
    for (const rect of Array.from(overlay.children)) {
      for (const [name, value] of Object.entries(box)) rect.setAttribute(name, String(value));
    }
  }, [document, selectedId]);

  if (!document) return null;

  const onClick = (event: MouseEvent<SVGSVGElement>) => {
    if (disabled) return;
    const target = event.target instanceof Element ? event.target.closest("[data-vf-id]") : null;
    const id = target?.getAttribute("data-vf-id") ?? null;
    const resolved = id ? findResolved(document, id) : null;
    select(resolved && isPaintable(resolved.element) ? resolved.element.id : null);
  };

  const [minX = "0", minY = "0", boxWidth = "0", boxHeight = "0"] = document.viewBox.trim().split(/[\s,]+/);
  const aspect = document.width / document.height;

  return (
    // Not keyboard-focusable: every colour and text is also reachable through the panels.
    <svg
      ref={svgRef}
      role="img"
      aria-label={label}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={document.viewBox}
      {...reactProps(document.attrs)}
      onClick={onClick}
      className={`block h-auto max-w-full ${CHECKERBOARD} ${disabled ? "pointer-events-none opacity-50" : "cursor-pointer"}`}
      // Fit the card: never wider than the card, taller than 60vh or larger than the original.
      style={{
        aspectRatio: `${document.width} / ${document.height}`,
        width: `min(100%, ${document.width}px, calc(60vh * ${aspect}))`,
      }}
    >
      {document.background ? (
        <rect x={minX} y={minY} width={boxWidth} height={boxHeight} fill={document.background} />
      ) : null}
      {document.elements.map((element) => (
        <ElementView key={element.id} element={element} />
      ))}
      <g ref={overlayRef} data-vf-overlay="" visibility="hidden" pointerEvents="none" fill="none">
        <rect className="stroke-white" strokeWidth={3} vectorEffect="non-scaling-stroke" />
        <rect className="stroke-vf-accent" strokeWidth={1.5} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      </g>
    </svg>
  );
}
