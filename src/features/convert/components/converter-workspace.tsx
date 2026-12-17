"use client";

import { useShallow } from "zustand/react/shallow";

import { ConversionControls } from "@/features/convert/components/conversion-controls";
import { ConversionOptions } from "@/features/convert/components/conversion-options";
import { EditedSvgPreview, ResultPreview } from "@/features/convert/components/result-preview";
import { useBackgroundPreview } from "@/features/convert/use-background-preview";
import { DownloadPanel } from "@/features/download/components/download-panel";
import { EditPanel } from "@/features/editor/components/edit-panel";
import { useEditPersistence } from "@/features/editor/use-edit-persistence";
import { useEditorDocument } from "@/features/editor/use-editor-document";
import { useEditorShortcuts } from "@/features/editor/use-editor-shortcuts";
import { TOUR_TARGET_CLASSES } from "@/features/tour/steps";
import { SourcePreview } from "@/features/upload/components/source-preview";
import { isJobRunning, useConverterStore } from "@/store/converter-store";

/**
 * Shown once an image exists. Rasters: settings, the original next to the
 * result, then the editor and downloads. SVG files: the original next to
 * the edited copy, then the editor and downloads (they are never traced).
 */
export function ConverterWorkspace() {
  const { source, saveStatus, running } = useConverterStore(
    useShallow((state) => ({
      source: state.source,
      saveStatus: state.saveStatus,
      running: isJobRunning(state.jobStatus),
    })),
  );
  useBackgroundPreview();
  useEditorDocument();
  useEditPersistence();
  useEditorShortcuts();
  if (!source) return null;
  const svgSource = source.format === "svg";

  return (
    <div className="flex flex-col gap-4">
      {svgSource ? null : (
        <section
          aria-label="Conversion settings"
          data-tour="settings"
          className={`flex flex-col gap-5 rounded-vf-lg border border-vf-border bg-vf-surface p-4 shadow-vf-panel ${TOUR_TARGET_CLASSES}`}
        >
          <ConversionOptions />
          <ConversionControls />
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <SourcePreview source={source} saveStatus={saveStatus} />
        {svgSource ? <EditedSvgPreview sourceId={source.id} /> : <ResultPreview />}
      </div>
      <EditPanel traced={!svgSource} disabled={running} />
      <DownloadPanel name={source.name} disabled={running} />
    </div>
  );
}
