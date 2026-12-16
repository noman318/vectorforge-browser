"use client";

import { useEffect, useRef } from "react";

import { PreviewCard } from "@/features/convert/components/preview-card";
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
    <PreviewCard
      title="Original"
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
      {/* eslint-disable-next-line @next/next/no-img-element -- blob URL, nothing for next/image to optimise */}
      <img
        ref={imageRef}
        alt={`Uploaded image ${source.name}`}
        width={source.width}
        height={source.height}
        className="h-auto max-h-[60vh] w-auto max-w-full object-contain"
      />
    </PreviewCard>
  );
}
