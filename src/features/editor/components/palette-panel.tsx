"use client";

import { useMemo, useRef, useState } from "react";

import { recolor } from "@/features/editor/commands";
import { ColorField } from "@/features/editor/components/color-field";
import { paletteOf } from "@/features/editor/document/tree";
import { useEditorStore } from "@/store/editor-store";

const plural = (count: number) => `${count.toLocaleString("en-US")} ${count === 1 ? "shape" : "shapes"}`;

/**
 * The colours used in the SVG (AGENTS.md §4.4). Picking a swatch and a new
 * colour recolours every shape drawn in it.
 */
export function PalettePanel({ disabled }: { disabled: boolean }) {
  const document = useEditorStore((state) => state.document);
  const palette = useMemo(() => (document ? paletteOf(document) : []), [document]);
  /** The swatch being edited, by its current colour. */
  const [selected, setSelected] = useState<string | null>(null);
  /** Colour the open picking session started from; its step is rebuilt from it on every change. */
  const originRef = useRef<string | null>(null);
  const active = palette.find((entry) => entry.color === selected) ?? null;

  const onChange = (value: string, mergeKey: string) => {
    if (!active) return;
    const editor = useEditorStore.getState();
    if (editor.openMergeKey !== mergeKey || originRef.current === null) originRef.current = active.color;
    const from = originRef.current;
    editor.execute((current) => recolor(current, from, value), mergeKey);
    setSelected(value);
  };

  return (
    <section aria-labelledby="palette-heading" className="flex flex-col gap-3">
      <div>
        <h3 id="palette-heading" className="text-sm font-medium">
          Colours
        </h3>
        <p className="text-sm text-vf-text-secondary">
          Pick a colour, then choose a new one: every shape in that colour changes.
        </p>
      </div>
      {palette.length === 0 ? (
        <p className="text-sm text-vf-text-tertiary">This SVG has no plain colours to change.</p>
      ) : (
        <ul aria-label="Colours used" className="flex flex-wrap gap-2">
          {palette.map((entry) => (
            <li key={entry.color}>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={entry.color === active?.color}
                aria-label={`${entry.color}, ${plural(entry.count)}`}
                title={`${entry.color} · ${plural(entry.count)}`}
                onClick={() => {
                  originRef.current = null;
                  setSelected(entry.color === active?.color ? null : entry.color);
                }}
                className="size-8 rounded-vf-sm border border-vf-border-strong hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:scale-100 disabled:cursor-not-allowed disabled:opacity-60 aria-pressed:outline-2 aria-pressed:outline-offset-2 aria-pressed:outline-vf-text motion-reduce:hover:scale-100"
                style={{ backgroundColor: entry.color }}
              />
            </li>
          ))}
        </ul>
      )}
      {active ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-vf-md bg-vf-surface-muted px-3 py-2">
          <ColorField
            label={`New colour for ${plural(active.count)}`}
            value={active.color}
            disabled={disabled}
            onChange={onChange}
            onCommit={() => {
              originRef.current = null;
            }}
          />
        </div>
      ) : null}
    </section>
  );
}
