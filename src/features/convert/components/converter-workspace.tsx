"use client";

import { useShallow } from "zustand/react/shallow";

import { ConversionControls } from "@/features/convert/components/conversion-controls";
import { ConversionOptions } from "@/features/convert/components/conversion-options";
import { ResultPreview } from "@/features/convert/components/result-preview";
import { useBackgroundPreview } from "@/features/convert/use-background-preview";
import { SourcePreview } from "@/features/upload/components/source-preview";
import { useConverterStore } from "@/store/converter-store";

/** Options, then the original and the result side by side. Shown once an image exists. */
export function ConverterWorkspace() {
  const { source, saveStatus } = useConverterStore(
    useShallow((state) => ({ source: state.source, saveStatus: state.saveStatus })),
  );
  useBackgroundPreview();
  if (!source) return null;

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-label="Conversion settings"
        className="flex flex-col gap-5 rounded-vf-lg border border-vf-border bg-vf-surface p-4 shadow-vf-panel"
      >
        <ConversionOptions />
        <ConversionControls />
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <SourcePreview source={source} saveStatus={saveStatus} />
        <ResultPreview />
      </div>
    </div>
  );
}
