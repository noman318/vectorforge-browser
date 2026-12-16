"use client";

import { useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { changeText, changeTextStyle } from "@/features/editor/commands";
import { ColorField } from "@/features/editor/components/color-field";
import { findResolved, type ResolvedElement } from "@/features/editor/document/tree";
import { useEditorStore } from "@/store/editor-store";

/** Web-safe fonts offered for text (AGENTS.md §4.5), with fallbacks. */
const FONT_CHOICES = [
  { label: "Arial", value: "Arial, Helvetica, sans-serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Tahoma", value: "Tahoma, Geneva, sans-serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', Helvetica, sans-serif" },
  { label: "Georgia", value: "Georgia, serif" },
  { label: "Times New Roman", value: "'Times New Roman', Times, serif" },
  { label: "Courier New", value: "'Courier New', Courier, monospace" },
] as const;

const FONT_SIZE = { min: 1, max: 999 } as const;

const fieldClass =
  "rounded-vf-sm border border-vf-border-strong bg-vf-surface px-2 py-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-vf-accent disabled:cursor-not-allowed disabled:opacity-60";

function TextItem({ entry, index, disabled }: { entry: ResolvedElement; index: number; disabled: boolean }) {
  const { element } = entry;
  const id = element.id;
  const execute = useEditorStore((state) => state.execute);
  const endMerge = useEditorStore((state) => state.endMerge);
  /** What is typed in the size field while it is not a valid size. */
  const [sizeDraft, setSizeDraft] = useState<string | null>(null);
  if (element.kind !== "text") return null;

  const name = `Text ${index + 1}`;
  const fontKnown = FONT_CHOICES.some((choice) => choice.value === element.fontFamily);
  const roundedSize = Math.round(entry.fontSize * 100) / 100;

  return (
    <li>
      <fieldset disabled={disabled} className="flex flex-col gap-2 rounded-vf-md border border-vf-border p-3">
        <legend className="px-1 text-sm font-medium">{name}</legend>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-vf-text-secondary">Text</span>
          <input
            type="text"
            value={element.content}
            maxLength={1000}
            onChange={(event) => {
              const value = event.target.value;
              execute((current) => changeText(current, id, value), `text:${id}`);
            }}
            onBlur={endMerge}
            className={fieldClass}
          />
        </label>
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <ColorField
            label="Colour"
            value={entry.fill ?? "#000000"}
            onChange={(value, mergeKey) =>
              execute((current) => changeTextStyle(current, id, { fill: value }), mergeKey)
            }
          />
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-vf-text-secondary">Size (px)</span>
            <input
              type="number"
              inputMode="decimal"
              min={FONT_SIZE.min}
              max={FONT_SIZE.max}
              value={sizeDraft ?? roundedSize}
              onChange={(event) => {
                const raw = event.target.value;
                const size = Number(raw);
                const valid = raw !== "" && size >= FONT_SIZE.min && size <= FONT_SIZE.max;
                setSizeDraft(valid ? null : raw);
                if (valid) execute((current) => changeTextStyle(current, id, { fontSize: size }), `size:${id}`);
              }}
              onBlur={() => {
                setSizeDraft(null);
                endMerge();
              }}
              className={`${fieldClass} w-20 font-mono tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-vf-text-secondary">Font</span>
            <select
              value={fontKnown ? (element.fontFamily ?? "") : ""}
              onChange={(event) => {
                const value = event.target.value;
                if (value) execute((current) => changeTextStyle(current, id, { fontFamily: value }));
              }}
              className={fieldClass}
            >
              {fontKnown ? null : <option value="">Original ({entry.fontFamily})</option>}
              {FONT_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {choice.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </fieldset>
    </li>
  );
}

/** Text elements of an opened SVG file (AGENTS.md §4.5). */
export function TextPanel({ traced, disabled }: { traced: boolean; disabled: boolean }) {
  const { document, textIds } = useEditorStore(
    useShallow((state) => ({ document: state.document, textIds: state.textIds })),
  );
  const entries = document
    ? textIds.flatMap((id) => {
        const entry = findResolved(document, id);
        return entry ? [entry] : [];
      })
    : [];

  return (
    <section aria-labelledby="text-heading" className="flex flex-col gap-3">
      <h3 id="text-heading" className="text-sm font-medium">
        Text
      </h3>
      {entries.length === 0 ? (
        <p className="text-sm text-vf-text-secondary">
          {traced
            ? "Traced images contain no editable text: tracing turns letters into shapes. Change their colour above. To edit text, open an SVG file that contains text."
            : "This SVG has no text elements."}
        </p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {entries.map((entry, index) => (
            <TextItem key={entry.element.id} entry={entry} index={index} disabled={disabled} />
          ))}
        </ul>
      )}
    </section>
  );
}
