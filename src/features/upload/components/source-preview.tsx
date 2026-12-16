"use client";

import { useEffect, useRef } from "react";

import { getSourceBlob } from "@/features/upload/source-blob";
import { formatBytes, formatDimensions } from "@/lib/format";
import type { SaveStatus, SourceImage } from "@/store/converter-store";

const FORMAT_LABELS: Record<SourceImage["format"], string> = {
  png: "PNG",
  jpeg: "JPEG",
  webp: "WebP",
  bmp: "BMP",
};

const SAVE_LABELS: Record<SaveStatus, { text: string; tone: string }> = {
  idle: { text: "", tone: "" },
  saving: { text: "Saving…", tone: "text-vf-text-secondary" },
  saved: { text: "Saved in this browser", tone: "text-vf-success" },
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

/** The uploaded (re-encoded) image with its details. */
export function SourcePreview({ source, saveStatus }: SourcePreviewProps) {
  const imageRef = useRef<HTMLImageElement>(null);

  // The object URL lives only as long as this image is shown.
  useEffect(() => {
    const image = imageRef.current;
    const blob = getSourceBlob(source.id);
    if (!image || !blob) return;
    const url = URL.createObjectURL(blob);
    image.src = url;
    return () => {
      image.removeAttribute("src");
      URL.revokeObjectURL(url);
    };
  }, [source.id]);

  const save = SAVE_LABELS[saveStatus];

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="flex min-h-64 items-center justify-center overflow-hidden rounded-vf-lg border border-vf-border bg-vf-surface-inset p-4">
        {/* eslint-disable-next-line @next/next/no-img-element -- blob URL, nothing for next/image to optimise */}
        <img
          ref={imageRef}
          alt={`Uploaded image ${source.name}`}
          width={source.width}
          height={source.height}
          className="max-h-[60vh] h-auto w-auto max-w-full object-contain"
        />
      </div>
      <dl className="flex flex-col gap-3 rounded-vf-lg border border-vf-border bg-vf-surface p-4 text-sm shadow-vf-panel">
        <div>
          <dt className="text-vf-text-tertiary">Name</dt>
          <dd className="break-all">{source.name}</dd>
        </div>
        <div>
          <dt className="text-vf-text-tertiary">Format</dt>
          <dd>{FORMAT_LABELS[source.format]}</dd>
        </div>
        <div>
          <dt className="text-vf-text-tertiary">Dimensions</dt>
          <dd className="font-mono tabular-nums">{formatDimensions(source.width, source.height)}</dd>
        </div>
        <div>
          <dt className="text-vf-text-tertiary">File size</dt>
          <dd className="font-mono tabular-nums">{formatBytes(source.originalBytes)}</dd>
        </div>
        {save.text ? (
          <p role="status" className={save.tone}>
            {save.text}
          </p>
        ) : null}
      </dl>
    </div>
  );
}
