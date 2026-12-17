"use client";

import { Download, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { Segmented } from "@/features/convert/components/segmented";
import {
  PngRenderError,
  downloadBlob,
  pngFileName,
  pngSize,
  renderPng,
  svgFileName,
} from "@/features/download/download";
import { serializeSvg } from "@/features/editor/document/serialize-svg";
import { TOUR_TARGET_CLASSES } from "@/features/tour/steps";
import { EXPORT_LIMITS } from "@/lib/config/limits";
import { formatDimensions } from "@/lib/format";
import { useEditorStore } from "@/store/editor-store";
import { usePreferencesStore, type PngScale } from "@/store/preferences-store";

const SCALE_OPTIONS = EXPORT_LIMITS.pngScales.map((scale) => ({
  value: String(scale) as `${PngScale}`,
  label: `${scale}×`,
}));

const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-vf-md px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent disabled:cursor-not-allowed disabled:opacity-60";

interface DownloadPanelProps {
  /** Name of the uploaded file; download names derive from it. */
  name: string;
  disabled: boolean;
}

/** SVG and PNG downloads of the document as it is now, edits included (AGENTS.md §4.7). */
export function DownloadPanel({ name, disabled }: DownloadPanelProps) {
  const document = useEditorStore((state) => state.document);
  const { pngScale, setPngScale } = usePreferencesStore(
    useShallow((state) => ({ pngScale: state.pngScale, setPngScale: state.setPngScale })),
  );
  const [rendering, setRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!document) return null;

  const size = pngSize(document.width, document.height, pngScale);

  const downloadSvg = () => {
    setError(null);
    downloadBlob(new Blob([serializeSvg(document)], { type: "image/svg+xml" }), svgFileName(name));
  };

  const downloadPng = async () => {
    setError(null);
    setRendering(true);
    try {
      downloadBlob(await renderPng(serializeSvg(document), size.width, size.height), pngFileName(name, pngScale));
    } catch (failure) {
      setError(failure instanceof PngRenderError ? failure.message : "The PNG could not be made.");
    } finally {
      setRendering(false);
    }
  };

  return (
    <section
      aria-label="Download"
      data-tour="download"
      className={`flex flex-col gap-4 rounded-vf-lg border border-vf-border bg-vf-surface p-4 shadow-vf-panel ${TOUR_TARGET_CLASSES}`}
    >
      <h2 className="text-base font-medium">Download</h2>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
        <div className="flex flex-col gap-1.5">
          <button
            type="button"
            onClick={downloadSvg}
            disabled={disabled}
            className={`${buttonClass} bg-vf-accent text-vf-on-accent hover:bg-vf-accent-hover active:bg-vf-accent-hover`}
          >
            <Download aria-hidden className="size-4" />
            Download SVG
          </button>
          <span className="font-mono text-xs text-vf-text-secondary">{svgFileName(name)}</span>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-40">
            <Segmented
              legend="PNG size"
              value={String(pngScale) as `${PngScale}`}
              options={SCALE_OPTIONS}
              onChange={(value) => setPngScale(Number(value) as PngScale)}
              disabled={disabled || rendering}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => void downloadPng()}
              disabled={disabled || rendering}
              aria-busy={rendering}
              className={`${buttonClass} border border-vf-border-strong bg-vf-surface hover:bg-vf-surface-muted active:bg-vf-surface-inset`}
            >
              {rendering ? (
                <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
              ) : (
                <Download aria-hidden className="size-4" />
              )}
              Download PNG
            </button>
            <span className="font-mono text-xs text-vf-text-secondary tabular-nums">
              {formatDimensions(size.width, size.height)}
              {size.capped ? ` (limited to ${EXPORT_LIMITS.maxPngEdgePx.toLocaleString("en-US")} px)` : ""}
            </span>
          </div>
        </div>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-vf-danger">
          {error}
        </p>
      ) : null}
    </section>
  );
}
