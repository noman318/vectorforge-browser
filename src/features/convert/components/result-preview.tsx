"use client";

import { useShallow } from "zustand/react/shallow";

import { PreviewCard } from "@/features/convert/components/preview-card";
import { EditorCanvas } from "@/features/editor/components/editor-canvas";
import { formatBytes, formatDimensions } from "@/lib/format";
import { isJobRunning, useConverterStore } from "@/store/converter-store";
import { useEditorStore } from "@/store/editor-store";

/**
 * The traced SVG, shown in the editor canvas: rendered inline from the
 * editor model, which was parsed from markup purified with DOMPurify.
 */
export function ResultPreview() {
  const { result, running } = useConverterStore(
    useShallow((state) => ({ result: state.result, running: isJobRunning(state.jobStatus) })),
  );
  const { loaded, loadError } = useEditorStore(
    useShallow((state) => ({
      loaded: result !== null && state.documentKey === result.id && state.document !== null,
      loadError: result !== null && state.documentKey === result.id ? state.loadError : null,
    })),
  );

  return (
    <PreviewCard
      title="SVG result"
      badge={
        result && running ? (
          <span className="text-xs text-vf-text-secondary">Previous result</span>
        ) : null
      }
      details={
        result
          ? [
              { label: "Shapes", value: result.shapes.toLocaleString("en-US"), mono: true },
              { label: "SVG size", value: formatBytes(result.bytes), mono: true },
              { label: "Dimensions", value: formatDimensions(result.width, result.height), mono: true, wide: true },
            ]
          : []
      }
    >
      {loaded ? (
        <EditorCanvas label="Traced SVG result" disabled={running} />
      ) : loadError ? (
        <p role="alert" className="max-w-xs text-center text-sm text-vf-danger">
          {loadError}
        </p>
      ) : (
        <p className="max-w-xs text-center text-sm text-vf-text-secondary">
          {result
            ? "Opening the result…"
            : running
              ? "The result appears here when tracing finishes."
              : "Choose your settings and convert. The SVG appears here, next to the original."}
        </p>
      )}
    </PreviewCard>
  );
}

/** An opened SVG file in the editor canvas, next to the original. */
export function EditedSvgPreview({ sourceId }: { sourceId: string }) {
  const { loaded, loadError } = useEditorStore(
    useShallow((state) => ({
      loaded: state.documentKey === sourceId && state.document !== null,
      loadError: state.documentKey === sourceId ? state.loadError : null,
    })),
  );

  return (
    <PreviewCard title="Edited SVG" details={[]}>
      {loaded ? (
        <EditorCanvas label="Edited SVG" />
      ) : loadError ? (
        <p role="alert" className="max-w-xs text-center text-sm text-vf-danger">
          {loadError}
        </p>
      ) : (
        <p className="max-w-xs text-center text-sm text-vf-text-secondary">Opening the SVG…</p>
      )}
    </PreviewCard>
  );
}
