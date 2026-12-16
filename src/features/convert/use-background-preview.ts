"use client";

import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";

import { ConversionFailure, requestBackgroundPreview } from "@/features/convert/convert-client";
import { clearPreviewPixels, setPreviewPixels } from "@/features/convert/preview-pixels";
import { getSourceBlob } from "@/features/upload/source-blob";
import { useConverterStore } from "@/store/converter-store";

/** Wait this long after the last settings change before making a preview (ms). */
const PREVIEW_DELAY_MS = 200;

/**
 * Keeps the background removal preview (AGENTS.md §4.3) in step with the
 * source image and settings while removal is on. Mount once, in the
 * converter workspace. Answers to outdated requests are dropped.
 */
export function useBackgroundPreview(): void {
  const { sourceId, enabled, mode, tolerance } = useConverterStore(
    useShallow((state) => ({
      // SVG files are never traced, so there is nothing to preview.
      sourceId: state.source?.format === "svg" ? null : (state.source?.id ?? null),
      enabled: state.options.removeBackground,
      mode: state.options.mode,
      tolerance: state.options.backgroundTolerance,
    })),
  );

  useEffect(() => {
    const converter = useConverterStore.getState();
    const image = sourceId ? getSourceBlob(sourceId) : null;
    if (!enabled || !image) {
      clearPreviewPixels();
      converter.previewCleared();
      return;
    }

    let stale = false;
    const run = () => {
      converter.previewStarted();
      requestBackgroundPreview(image, mode, tolerance).then(
        (preview) => {
          if (stale) return;
          const id = crypto.randomUUID();
          setPreviewPixels(id, preview.pixels);
          converter.previewReady({
            id,
            width: preview.width,
            height: preview.height,
            removed: preview.removed,
            color: preview.color,
          });
        },
        (error: unknown) => {
          if (stale) return;
          // A cancelled conversion discarded the worker under this preview: ask again.
          if (error instanceof ConversionFailure && error.reason === "cancelled") run();
          else converter.previewFailed("The background preview could not be made.");
        },
      );
    };
    const timer = setTimeout(run, PREVIEW_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [sourceId, enabled, mode, tolerance]);
}
