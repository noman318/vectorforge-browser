/**
 * Converter store — the current session on the converter screen.
 *
 * Owns: the upload status and its error, metadata of the image being worked
 * on, whether it was saved to browser storage, the conversion settings, the
 * background removal preview state, the conversion job state and metadata
 * of the result.
 *
 * Must NOT own: the image (`Blob`), the SVG markup (can be megabytes; kept
 * out so devtools never serialises it), preview pixels, object URLs or
 * workers. The image lives in `src/features/upload/source-blob.ts` keyed by
 * `source.id`, the SVG in `src/features/convert/result-svg.ts` keyed by
 * `result.id`, preview pixels in `src/features/convert/preview-pixels.ts`
 * keyed by `backgroundPreview.id`.
 * Not persisted: saved images and results live in IndexedDB.
 *
 * Used by: the upload panel, source preview, conversion options, status and
 * result preview, the upload flow (`upload-file.ts`), the conversion flow
 * (`run-conversion.ts`), the preview hook (`use-background-preview.ts`) and
 * the history actions (`src/features/history/history-actions.ts`), which
 * reopen saved records.
 */
import { create } from "zustand";
import { devtools } from "zustand/middleware";

import { MODE_PRESETS } from "@/lib/config/presets";
import type { UploadErrorCode } from "@/lib/processing/upload-error";
import type { StorageErrorCode } from "@/storage/errors";
import { usePreferencesStore } from "@/store/preferences-store";
import type {
  ConversionMode,
  ConversionOptions,
  ConversionStage,
  SourceFormat,
  StoredImageType,
} from "@/types/conversion";

export interface SourceImage {
  /** Session ID; keys the blob in `source-blob.ts`. Not the record ID. */
  id: string;
  /** File name as picked by the user. */
  name: string;
  /**
   * Format detected from the file signature. `svg` sources are opened in the
   * editor directly and never converted.
   */
  format: SourceFormat;
  /** Size in pixels, after EXIF orientation; for SVG the display size. */
  width: number;
  height: number;
  /** MIME type of the stored image (re-encoded raster or sanitised SVG). */
  mimeType: StoredImageType;
  /** Size of the stored image, in bytes. */
  bytes: number;
  /** Size of the uploaded file, in bytes. */
  originalBytes: number;
}

export type UploadStatus = "idle" | "importing" | "ready" | "failed";

/**
 * `idle` before an image exists; otherwise how saving it went. `deleted`
 * when its record was deleted from the history while it is still open.
 */
export type SaveStatus = "idle" | "saving" | "saved" | "deleted" | StorageErrorCode;

/**
 * `idle` before the first conversion of the current source; a stage while
 * the worker runs; then how it ended. Never a percentage: VTracer reports none.
 */
export type JobStatus = "idle" | ConversionStage | "done" | "failed" | "cancelled";

export interface ResultInfo {
  /** Keys the SVG markup in `result-svg.ts`. */
  id: string;
  /** SVG `width`/`height` (the original image size), in pixels. */
  width: number;
  height: number;
  /** Size of the SVG markup, in bytes. */
  bytes: number;
  /** Number of drawn shapes in the SVG. */
  shapes: number;
  /** Worker time, in milliseconds. */
  ms: number;
}

export interface BackgroundPreviewInfo {
  /** Keys the pixels in `preview-pixels.ts`. */
  id: string;
  /** Size of the preview: the traced size for the current mode, in pixels. */
  width: number;
  height: number;
  /** Share of the image removed as background, 0–1. */
  removed: number;
  /** Background colour found on the border (`#rrggbb`); `null` if the border is already transparent. */
  color: string | null;
}

/** `idle` while background removal is off; `loading` while the worker makes a preview. */
export type PreviewStatus = "idle" | "loading" | "ready" | "failed";

export interface ConverterState {
  /**
   * `importing` while the worker validates and re-encodes a file; `ready`
   * when `source` is set; `failed` when the last upload was rejected (an
   * earlier `source` stays shown).
   */
  uploadStatus: UploadStatus;
  /** Why the last upload was rejected; `null` unless `uploadStatus` is `failed`. */
  uploadError: { code: UploadErrorCode; message: string } | null;
  /** The image being worked on, or `null` before the first upload. */
  source: SourceImage | null;
  /** Whether `source` reached IndexedDB. */
  saveStatus: SaveStatus;
  /** ID of the stored record for `source`, once saved. */
  recordId: string | null;
  /** Settings for the next conversion. Ranges: `OPTION_RANGES`. */
  options: ConversionOptions;
  /** State of the background removal preview for the current source and settings. */
  previewStatus: PreviewStatus;
  /**
   * The latest preview for the current source. Kept while a newer one is
   * `loading` so the image does not flicker; cleared with a new source.
   */
  backgroundPreview: BackgroundPreviewInfo | null;
  /** User-facing reason; `null` unless `previewStatus` is `failed`. */
  previewError: string | null;
  /** Conversion job state for the current source. */
  jobStatus: JobStatus;
  /** When the running job started (ms since the epoch); `null` when none runs. */
  jobStartedAt: number | null;
  /** User-facing reason of the last failure; `null` unless `jobStatus` is `failed`. */
  jobError: string | null;
  /** The latest result for the current source; kept when a later attempt fails. */
  result: ResultInfo | null;
}

export interface ConverterActions {
  /** Marks an upload as running and clears the previous error. */
  importStarted: () => void;
  /** Replaces the source image; saving starts as `saving`. */
  importSucceeded: (source: SourceImage) => void;
  /** Records a rejected upload. Keeps any previous source. */
  importFailed: (error: { code: UploadErrorCode; message: string }) => void;
  /** Marks `sourceId` as saved under `recordId`; ignored if the source changed meanwhile. */
  sourceSaved: (sourceId: string, recordId: string) => void;
  /** Marks saving `sourceId` as failed; ignored if the source changed meanwhile. */
  sourceSaveFailed: (sourceId: string, reason: StorageErrorCode) => void;
  /** Switches mode and loads that mode's preset settings; background settings are kept. */
  setMode: (mode: ConversionMode) => void;
  /** Changes individual settings; callers keep values within `OPTION_RANGES`. */
  updateOptions: (changes: Partial<Omit<ConversionOptions, "mode">>) => void;
  /** Marks a preview as being made. */
  previewStarted: () => void;
  /** Shows a finished preview; its pixels must already be in `preview-pixels.ts`. */
  previewReady: (preview: BackgroundPreviewInfo) => void;
  /** Records a failed preview. */
  previewFailed: (message: string) => void;
  /** Background removal turned off: no preview. */
  previewCleared: () => void;
  /** Marks a job as started; clears the previous error. */
  conversionStarted: () => void;
  /** Records the stage the worker reported. Ignored when no job runs. */
  stageReached: (stage: ConversionStage) => void;
  /** Stores result metadata and ends the job as `done`. */
  conversionSucceeded: (result: ResultInfo) => void;
  /** Ends the job as `failed` (with a message) or `cancelled`. Keeps an earlier result. */
  conversionEnded: (status: "failed" | "cancelled", message?: string) => void;
  /**
   * Shows a saved record again (AGENTS.md §4.6): its image, settings and
   * latest result. The image blob and SVG must already be in `source-blob.ts`
   * and `result-svg.ts`. Clears any upload error and preview.
   */
  recordOpened: (opened: {
    source: SourceImage;
    recordId: string;
    options: ConversionOptions;
    result: ResultInfo | null;
  }) => void;
  /**
   * Records were deleted from storage (`"all"` after Clear all). If the
   * open image's record is among them, it is no longer saved: `recordId`
   * becomes `null` and `saveStatus` `deleted`. The image stays open.
   */
  recordsDeleted: (ids: readonly string[] | "all") => void;
  /** Returns to the empty upload screen. */
  reset: () => void;
}

export type ConverterStore = ConverterState & ConverterActions;

const NO_PREVIEW = {
  previewStatus: "idle",
  backgroundPreview: null,
  previewError: null,
} as const satisfies Partial<ConverterState>;

const IDLE_JOB = {
  jobStatus: "idle",
  jobStartedAt: null,
  jobError: null,
  result: null,
} as const satisfies Partial<ConverterState>;

/**
 * Settings start from the preset of the preferred mode. Preferences hydrate
 * synchronously from localStorage, and options are only rendered once an
 * image exists (client-only), so this cannot cause a hydration mismatch.
 */
function initialState(): ConverterState {
  return {
    uploadStatus: "idle",
    uploadError: null,
    source: null,
    saveStatus: "idle",
    recordId: null,
    options: MODE_PRESETS[usePreferencesStore.getState().defaultMode].options,
    ...NO_PREVIEW,
    ...IDLE_JOB,
  };
}

export const isJobRunning = (status: JobStatus): boolean =>
  status === "preparing" || status === "tracing" || status === "optimizing";

export const useConverterStore = create<ConverterStore>()(
  devtools(
    (set) => ({
      ...initialState(),
      importStarted: () =>
        set({ uploadStatus: "importing", uploadError: null }, false, "converter/importStarted"),
      importSucceeded: (source) =>
        set(
          {
            uploadStatus: "ready",
            uploadError: null,
            source,
            saveStatus: "saving",
            recordId: null,
            ...NO_PREVIEW,
            ...IDLE_JOB,
          },
          false,
          "converter/importSucceeded",
        ),
      importFailed: (error) =>
        set({ uploadStatus: "failed", uploadError: error }, false, "converter/importFailed"),
      sourceSaved: (sourceId, recordId) =>
        set(
          (state) => (state.source?.id === sourceId ? { saveStatus: "saved", recordId } : state),
          false,
          "converter/sourceSaved",
        ),
      sourceSaveFailed: (sourceId, reason) =>
        set(
          (state) => (state.source?.id === sourceId ? { saveStatus: reason } : state),
          false,
          "converter/sourceSaveFailed",
        ),
      setMode: (mode) =>
        set(
          (state) => ({
            options: {
              ...MODE_PRESETS[mode].options,
              removeBackground: state.options.removeBackground,
              backgroundTolerance: state.options.backgroundTolerance,
            },
          }),
          false,
          "converter/setMode",
        ),
      updateOptions: (changes) =>
        set((state) => ({ options: { ...state.options, ...changes } }), false, "converter/updateOptions"),
      previewStarted: () =>
        set({ previewStatus: "loading", previewError: null }, false, "converter/previewStarted"),
      previewReady: (preview) =>
        set(
          { previewStatus: "ready", backgroundPreview: preview, previewError: null },
          false,
          "converter/previewReady",
        ),
      previewFailed: (message) =>
        set({ previewStatus: "failed", previewError: message }, false, "converter/previewFailed"),
      previewCleared: () => set(NO_PREVIEW, false, "converter/previewCleared"),
      conversionStarted: () =>
        set(
          { jobStatus: "preparing", jobStartedAt: Date.now(), jobError: null },
          false,
          "converter/conversionStarted",
        ),
      stageReached: (stage) =>
        set(
          (state) => (isJobRunning(state.jobStatus) ? { jobStatus: stage } : state),
          false,
          "converter/stageReached",
        ),
      conversionSucceeded: (result) =>
        set({ jobStatus: "done", jobStartedAt: null, result }, false, "converter/conversionSucceeded"),
      conversionEnded: (status, message) =>
        set(
          {
            jobStatus: status,
            jobStartedAt: null,
            jobError: status === "failed" ? (message ?? null) : null,
          },
          false,
          "converter/conversionEnded",
        ),
      recordOpened: ({ source, recordId, options, result }) =>
        set(
          {
            uploadStatus: "ready",
            uploadError: null,
            source,
            saveStatus: "saved",
            recordId,
            options,
            ...NO_PREVIEW,
            ...IDLE_JOB,
            jobStatus: result ? "done" : "idle",
            result,
          },
          false,
          "converter/recordOpened",
        ),
      recordsDeleted: (ids) =>
        set(
          (state) =>
            state.recordId !== null && (ids === "all" || ids.includes(state.recordId))
              ? { recordId: null, saveStatus: "deleted" }
              : state,
          false,
          "converter/recordsDeleted",
        ),
      reset: () => set(initialState(), false, "converter/reset"),
    }),
    { name: "converter", enabled: process.env.NODE_ENV === "development" },
  ),
);
