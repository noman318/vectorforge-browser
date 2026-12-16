"use client";

import { useShallow } from "zustand/react/shallow";

import { BackgroundOptions } from "@/features/convert/components/background-options";
import { Segmented } from "@/features/convert/components/segmented";
import { Slider } from "@/features/convert/components/slider";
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

/** Basic conversion settings (AGENTS.md §4.2, §4.3), all shown together. */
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
        <Slider
          label="Threshold"
          value={options.threshold}
          min={OPTION_RANGES.threshold.min}
          max={OPTION_RANGES.threshold.max}
          disabled={running}
          onChange={(threshold) => updateOptions({ threshold })}
          hint="Pixels darker than this become black. Raise it to keep faint lines."
        />
      ) : (
        <Slider
          label="Colours"
          value={options.colors}
          min={OPTION_RANGES.colors.min}
          max={OPTION_RANGES.colors.max}
          disabled={running}
          onChange={(colors) => updateOptions({ colors })}
          hint="The most colours the result may use. Fewer colours give simpler shapes."
        />
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Segmented
          legend="Detail"
          hint="Higher keeps small specks and fine edges; lower drops them for a cleaner result."
          value={options.detail}
          options={LEVEL_OPTIONS}
          disabled={running}
          onChange={(detail) => updateOptions({ detail })}
        />
        <Segmented
          legend="Smoothness"
          hint="Higher gives rounder, simpler curves; lower keeps sharp corners."
          value={options.smoothness}
          options={LEVEL_OPTIONS}
          disabled={running}
          onChange={(smoothness) => updateOptions({ smoothness })}
        />
      </div>

      <BackgroundOptions disabled={running} />
    </div>
  );
}
