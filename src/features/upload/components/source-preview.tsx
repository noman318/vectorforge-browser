"use client";

import { useEffect, useRef } from "react";
import { useShallow } from "zustand/react/shallow";

import { CHECKERBOARD, PreviewCard } from "@/features/convert/components/preview-card";
import { getPreviewPixels } from "@/features/convert/preview-pixels";
import { getSourceBlob } from "@/features/upload/source-blob";
import { formatBytes, formatDimensions } from "@/lib/format";
import { purifySvg } from "@/lib/svg/purify";
import {
  useConverterStore,
  type BackgroundPreviewInfo,
  type SaveStatus,
  type SourceImage,
} from "@/store/converter-store";

const FORMAT_LABELS: Record<SourceImage["format"], string> = {
  png: "PNG",
  jpeg: "JPEG",
  webp: "WebP",
  bmp: "BMP",
  svg: "SVG",
};

const SAVE_LABELS: Record<SaveStatus, { text: string; tone: string }> = {
  idle: { text: "", tone: "" },
  saving: { text: "Saving…", tone: "text-vf-text-secondary" },
  saved: { text: "Saved in this browser", tone: "text-vf-success" },
  deleted: {
    text: "Removed from this browser's saved items. You can still work on this image.",
    tone: "text-vf-text-secondary",
  },
  "quota-exceeded": {
    text: "Not saved: browser storage is full. You can still work on this image.",
    tone: "text-vf-warning",
  },
  unavailable: {
    text: "Not saved: browser storage is unavailable. You can still work on this image.",
    tone: "text-vf-warning",
  },
  failed: {
    text: "Not saved: browser storage failed. You can still work on this image.",
    tone: "text-vf-warning",
  },
};

interface SourcePreviewProps {
  source: SourceImage;
  saveStatus: SaveStatus;
}

/**
 * The pixels that will be traced, with the background removed. Drawn at the
 * traced size, so it shows exactly what the tracer receives.
 */
function BackgroundPreviewCanvas({ preview, updating }: { preview: BackgroundPreviewInfo; updating: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const pixels = getPreviewPixels(preview.id);
    const context = canvas?.getContext("2d");
    if (!context || !pixels) return;
    context.putImageData(new ImageData(new Uint8ClampedArray(pixels), preview.width, preview.height), 0, 0);
  }, [preview]);

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label="Background removal preview"
      width={preview.width}
      height={preview.height}
      className={`h-auto max-h-[60vh] w-auto max-w-full ${CHECKERBOARD} ${updating ? "opacity-60" : ""}`}
    />
  );
}

/** The uploaded (re-encoded) image with its details, or its background removal preview. */
export function SourcePreview({ source, saveStatus }: SourcePreviewProps) {
  const imageRef = useRef<HTMLImageElement>(null);
  const { removeBackground, previewStatus, preview } = useConverterStore(
    useShallow((state) => ({
      removeBackground: state.options.removeBackground,
      previewStatus: state.previewStatus,
      preview: state.backgroundPreview,
    })),
  );
  const showPreview = removeBackground && preview !== null;

  // The object URL lives only as long as this image is shown.
  useEffect(() => {
    const image = imageRef.current;
    const blob = getSourceBlob(source.id);
    if (!image || !blob) return;
    let url: string | null = null;
    let stale = false;
    const show = (shown: Blob) => {
      if (stale) return;
      url = URL.createObjectURL(shown);
      image.src = url;
    };
    if (source.format === "svg") {
      // Second sanitising pass before rendering (AGENTS.md §10).
      void blob.text().then((svg) => show(new Blob([purifySvg(svg)], { type: "image/svg+xml" })));
    } else {
      show(blob);
    }
    return () => {
      stale = true;
      image.removeAttribute("src");
      if (url) URL.revokeObjectURL(url);
    };
  }, [source.id, source.format]);

  const save = SAVE_LABELS[saveStatus];

  return (
    <PreviewCard
      title="Original"
      badge={
        removeBackground ? (
          <span className="text-xs text-vf-text-secondary">
            {previewStatus === "loading" ? "Updating preview…" : showPreview ? "Background removal preview" : null}
          </span>
        ) : null
      }
      details={[
        { label: "Name", value: source.name, wide: true },
        { label: "Format", value: FORMAT_LABELS[source.format] },
        { label: "File size", value: formatBytes(source.originalBytes), mono: true },
        { label: "Dimensions", value: formatDimensions(source.width, source.height), mono: true, wide: true },
      ]}
      footer={
        save.text ? (
          <p role="status" className={`text-sm ${save.tone}`}>
            {save.text}
          </p>
        ) : null
      }
    >
      {showPreview ? (
        <BackgroundPreviewCanvas preview={preview} updating={previewStatus === "loading"} />
      ) : null}
      {/* Kept mounted (hidden) under the preview so its object URL is not recreated. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- blob URL, nothing for next/image to optimise */}
      <img
        ref={imageRef}
        alt={`Uploaded image ${source.name}`}
        width={source.width}
        height={source.height}
        className={`h-auto max-h-[60vh] w-auto max-w-full object-contain ${showPreview ? "hidden" : ""}`}
      />
    </PreviewCard>
  );
}
