"use client";

import { CircleAlert, ImageUp, LoaderCircle } from "lucide-react";
import { useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { useShallow } from "zustand/react/shallow";

import { uploadFile } from "@/features/upload/upload-file";
import { TOUR_TARGET_CLASSES } from "@/features/tour/steps";
import { UPLOAD_LIMITS } from "@/lib/config/limits";
import { formatDimensions } from "@/lib/format";
import { isJobRunning, useConverterStore } from "@/store/converter-store";

/**
 * Advisory only — it filters the file picker. The real check is the
 * signature sniffing in the import worker.
 */
const ACCEPT =
  "image/png,image/jpeg,image/webp,image/bmp,image/svg+xml,.png,.jpg,.jpeg,.webp,.bmp,.svg";

const MB = 1024 * 1024;
const LIMITS_HINT = `PNG, JPEG, WebP or BMP · up to ${UPLOAD_LIMITS.maxFileSizeBytes / MB} MB and ${formatDimensions(UPLOAD_LIMITS.maxWidthPx, UPLOAD_LIMITS.maxHeightPx)}`;
const SVG_HINT = `SVG files (up to ${UPLOAD_LIMITS.maxSvgBytes / MB} MB) open directly for editing colours and text.`;

/**
 * Upload step: a drop zone before the first image, then a compact bar to
 * replace it. Locked while a conversion runs (AGENTS.md §6: one at a time).
 */
export function UploadPanel() {
  const { uploadStatus, uploadError, hasSource, converting } = useConverterStore(
    useShallow((state) => ({
      uploadStatus: state.uploadStatus,
      uploadError: state.uploadError,
      hasSource: state.source !== null,
      converting: isJobRunning(state.jobStatus),
    })),
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const importing = uploadStatus === "importing";
  const locked = importing || converting;

  const startUpload = (files: FileList | null) => {
    const file = files?.[0];
    if (file && !locked) void uploadFile(file);
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    startUpload(event.target.files);
    // Allow picking the same file again.
    event.target.value = "";
  };

  const onDragOver = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = locked ? "none" : "copy";
    setDragging(true);
  };

  const onDragLeave = (event: DragEvent) => {
    // Ignore moves between child elements.
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragging(false);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    startUpload(event.dataTransfer.files);
  };

  const pickButton = (label: string, variant: "primary" | "secondary") => (
    <button
      type="button"
      onClick={() => inputRef.current?.click()}
      disabled={locked}
      className={
        variant === "primary"
          ? "inline-flex items-center gap-2 rounded-vf-md bg-vf-accent px-4 py-2 text-sm font-medium text-vf-on-accent hover:bg-vf-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-accent-hover disabled:cursor-not-allowed disabled:opacity-60"
          : "inline-flex items-center gap-2 rounded-vf-md border border-vf-border-strong bg-vf-surface px-3 py-1.5 text-sm font-medium hover:bg-vf-surface-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vf-accent active:bg-vf-surface-inset disabled:cursor-not-allowed disabled:opacity-60"
      }
    >
      {importing ? (
        <LoaderCircle aria-hidden className="size-4 animate-spin motion-reduce:animate-none" />
      ) : null}
      {importing ? "Reading image…" : label}
    </button>
  );

  return (
    <section
      aria-label="Upload"
      aria-busy={importing}
      data-tour="upload"
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`flex flex-col gap-4 rounded-vf-lg ${TOUR_TARGET_CLASSES}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        onChange={onInputChange}
        className="sr-only"
        tabIndex={-1}
        aria-label="Image file"
      />

      {hasSource ? (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-vf-md ${dragging ? "outline-2 outline-offset-4 outline-vf-accent outline-dashed" : ""}`}
        >
          <p className="text-sm text-vf-text-secondary">
            {converting
              ? "Cancel the conversion to use another image."
              : "Drop another image here or choose one to replace it."}
          </p>
          {pickButton("Choose another image", "secondary")}
        </div>
      ) : (
        <div
          className={`flex min-h-72 flex-col items-center justify-center gap-3 rounded-vf-lg border-2 border-dashed px-4 py-10 text-center transition-colors ${
            dragging
              ? "border-vf-accent bg-vf-accent-soft"
              : "border-vf-border-strong bg-vf-surface"
          }`}
        >
          <ImageUp aria-hidden className="size-8 text-vf-text-tertiary" />
          <p className="font-medium">Drop an image here</p>
          {pickButton("Choose image", "primary")}
          <p className="text-sm text-vf-text-secondary">
            {LIMITS_HINT}
            <br />
            {SVG_HINT}
          </p>
        </div>
      )}

      {uploadError ? (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-vf-md border border-vf-danger/30 bg-vf-surface px-3 py-2 text-sm text-vf-danger"
        >
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {uploadError.message}
        </p>
      ) : null}
    </section>
  );
}
