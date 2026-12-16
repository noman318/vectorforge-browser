"use client";

import { useShallow } from "zustand/react/shallow";

import { Segmented } from "@/features/convert/components/segmented";
import { OPTION_RANGES } from "@/lib/config/limits";
import { MODE_PRESETS } from "@/lib/config/presets";
import { isJobRunning, useConverterStore } from "@/store/converter-store";
import { usePreferencesStore } from "@/store/preferences-store";
import { CONVERSION_MODES, type Level } from "@/types/conversion";

const MODE_OPTIONS = CONVERSION_MODES.map((mode) => ({ value: mode, label: MODE_PRESETS[mode].label }));

const LEVEL_OPTIONS: readonly { value: Level; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const sliderClass =
  "w-full accent-vf-accent disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent";

/** Basic conversion settings (AGENTS.md §4.2), all shown together. */
export function ConversionOptions() {
  const { options, running } = useConverterStore(
    useShallow((state) => ({ options: state.options, running: isJobRunning(state.jobStatus) })),
  );
  const setMode = useConverterStore((state) => state.setMode);
  const updateOptions = useConverterStore((state) => state.updateOptions);
  const setDefaultMode = usePreferencesStore((state) => state.setDefaultMode);

  const isBlackWhite = options.mode === "blackWhite";

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <Segmented
          legend="Mode"
          value={options.mode}
          options={MODE_OPTIONS}
          disabled={running}
          onChange={(mode) => {
            setMode(mode);
            // The last mode used becomes the default for next time.
            setDefaultMode(mode);
          }}
        />
        <p className="text-sm text-vf-text-secondary">{MODE_PRESETS[options.mode].hint}</p>
      </div>

      {isBlackWhite ? (
        <label className="flex flex-col gap-1.5">
          <span className="flex items-baseline justify-between text-sm font-medium">
            Threshold
            <output className="font-mono text-vf-text-secondary tabular-nums">{options.threshold}</output>
          </span>
          <input
            type="range"
            min={OPTION_RANGES.threshold.min}
            max={OPTION_RANGES.threshold.max}
            value={options.threshold}
            disabled={running}
            onChange={(event) => updateOptions({ threshold: Number(event.target.value) })}
            className={sliderClass}
          />
          <span className="text-sm text-vf-text-secondary">
            Pixels darker than this become black. Raise it to keep faint lines.
          </span>
        </label>
      ) : (
        <label className="flex flex-col gap-1.5">
          <span className="flex items-baseline justify-between text-sm font-medium">
            Colours
            <output className="font-mono text-vf-text-secondary tabular-nums">{options.colors}</output>
          </span>
          <input
            type="range"
            min={OPTION_RANGES.colors.min}
            max={OPTION_RANGES.colors.max}
            value={options.colors}
            disabled={running}
            onChange={(event) => updateOptions({ colors: Number(event.target.value) })}
            className={sliderClass}
          />
          <span className="text-sm text-vf-text-secondary">
            The most colours the result may use. Fewer colours give simpler shapes.
          </span>
        </label>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Segmented
          legend="Detail"
          value={options.detail}
          options={LEVEL_OPTIONS}
          disabled={running}
          onChange={(detail) => updateOptions({ detail })}
        />
        <Segmented
          legend="Smoothness"
          value={options.smoothness}
          options={LEVEL_OPTIONS}
          disabled={running}
          onChange={(smoothness) => updateOptions({ smoothness })}
        />
      </div>
    </div>
  );
}
