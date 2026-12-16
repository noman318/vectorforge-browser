"use client";

import { useId, type ReactNode } from "react";

interface SliderProps {
  label: string;
  value: number;
  /** Value as shown next to the label; defaults to `value`. */
  display?: string;
  min: number;
  max: number;
  disabled?: boolean;
  hint: ReactNode;
  onChange: (value: number) => void;
}

/**
 * Range input with its label, current value and hint. Labelled with
 * `htmlFor`: a wrapping `<label>` would bind to the `<output>`, which is
 * labelable too, and leave the slider without a name.
 */
export function Slider({ label, value, display, min, max, disabled = false, hint, onChange }: SliderProps) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-sm font-medium">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id} className="font-mono text-vf-text-secondary tabular-nums">
          {display ?? value}
        </output>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-vf-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:cursor-not-allowed disabled:opacity-60"
      />
      <p id={`${id}-hint`} className="text-sm text-vf-text-secondary">
        {hint}
      </p>
    </div>
  );
}
