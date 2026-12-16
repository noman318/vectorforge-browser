"use client";

import { useId } from "react";

interface SegmentedProps<T extends string> {
  legend: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  /** Short help shown under the control (AGENTS.md §4.8). */
  hint?: string;
}

/** A row of radio buttons styled as a segmented control. */
export function Segmented<T extends string>({
  legend,
  value,
  options,
  onChange,
  disabled = false,
  hint,
}: SegmentedProps<T>) {
  const name = useId();
  const hintId = useId();
  return (
    <fieldset
      disabled={disabled}
      aria-describedby={hint ? hintId : undefined}
      className="flex min-w-0 flex-col gap-1.5"
    >
      <legend className="mb-1.5 text-sm font-medium">{legend}</legend>
      <div className="inline-flex w-full rounded-vf-md border border-vf-border-strong bg-vf-surface-muted p-0.5">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative flex-1 cursor-pointer has-disabled:cursor-not-allowed"
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="peer sr-only"
            />
            <span className="block rounded-[calc(var(--radius-vf-md)-2px)] px-3 py-1.5 text-center text-sm whitespace-nowrap text-vf-text-secondary peer-checked:bg-vf-surface peer-checked:font-medium peer-checked:text-vf-text peer-checked:shadow-vf-panel peer-focus-visible:outline-2 peer-focus-visible:outline-offset-1 peer-focus-visible:outline-vf-accent peer-disabled:opacity-60 hover:text-vf-text">
              {option.label}
            </span>
          </label>
        ))}
      </div>
      {hint ? (
        <p id={hintId} className="text-sm text-vf-text-secondary">
          {hint}
        </p>
      ) : null}
    </fieldset>
  );
}
