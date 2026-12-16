"use client";

import { useEffect, useId, useRef } from "react";

import { useEditorStore } from "@/store/editor-store";

interface ColorFieldProps {
  label: string;
  /** `#rrggbb`. */
  value: string;
  disabled?: boolean;
  /**
   * Called for every change while the picker is open, with a merge key: all
   * changes of one picking session merge into one undo step (AGENTS.md §7).
   */
  onChange: (value: string, mergeKey: string) => void;
  /** Called when the picking session ends (the picker closes). */
  onCommit?: () => void;
}

/** Native colour picker with a label and its value in hex. */
export function ColorField({ label, value, disabled = false, onChange, onCommit }: ColorFieldProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const commitRef = useRef(onCommit);
  useEffect(() => {
    commitRef.current = onCommit;
  });

  // React's onChange fires on every `input` event; the native `change` event
  // fires once, when the user is done picking.
  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const onNativeChange = () => {
      useEditorStore.getState().endMerge();
      commitRef.current?.();
    };
    input.addEventListener("change", onNativeChange);
    return () => input.removeEventListener("change", onNativeChange);
  }, []);

  return (
    <div className="flex items-center gap-2">
      <input
        ref={inputRef}
        id={id}
        type="color"
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value.toLowerCase(), `color:${id}`)}
        className="h-8 w-10 shrink-0 cursor-pointer rounded-vf-sm border border-vf-border-strong bg-vf-surface p-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:cursor-not-allowed disabled:opacity-60"
      />
      <label htmlFor={id} className="text-sm">
        {label}
      </label>
      <span className="font-mono text-xs text-vf-text-secondary tabular-nums">{value}</span>
    </div>
  );
}
