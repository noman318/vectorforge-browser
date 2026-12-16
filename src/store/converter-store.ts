/**
 * Converter store — the current session on the converter screen.
 *
 * Owns: the upload status and its error, metadata of the image being worked
 * on, whether it was saved to browser storage, the conversion settings, the
 * conversion job state and metadata of the result.
 *
 * Must NOT own: the image (`Blob`), the SVG markup (can be megabytes; kept
 * out so devtools never serialises it), object URLs or workers. The image
 * lives in `src/features/upload/source-blob.ts` keyed by `source.id`, the
 * SVG in `src/features/convert/result-svg.ts` keyed by `result.id`.
 * Not persisted: saved images and results live in IndexedDB.
 *
 * Used by: the upload panel, source preview, conversion options, status and
 * result preview, the upload flow (`upload-file.ts`) and the conversion flow
 * (`run-conversion.ts`).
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
  RasterFormat,
  StoredImageType,
} from "@/types/conversion";

export interface SourceImage {
  /** Session ID; keys the blob in `source-blob.ts`. Not the record ID. */
  id: string;
  /** File name as picked by the user. */
  name: string;
  /** Format detected from the file signature. */
  format: RasterFormat;
  /** Size in pixels, after EXIF orientation. */
  width: number;
  height: number;
  /** MIME type of the re-encoded image. */
  mimeType: StoredImageType;
  /** Size of the re-encoded image, in bytes. */
  bytes: number;
  /** Size of the uploaded file, in bytes. */
  originalBytes: number;
}

export type UploadStatus = "idle" | "importing" | "ready" | "failed";

/** `idle` before an image exists; otherwise how saving it went. */
export type SaveStatus = "idle" | "saving" | "saved" | StorageErrorCode;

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
  /** Switches mode and loads that mode's preset settings. */
  setMode: (mode: ConversionMode) => void;
  /** Changes individual settings; callers keep values within `OPTION_RANGES`. */
  updateOptions: (changes: Partial<Omit<ConversionOptions, "mode">>) => void;
  /** Marks a job as started; clears the previous error. */
  conversionStarted: () => void;
  /** Records the stage the worker reported. Ignored when no job runs. */
  stageReached: (stage: ConversionStage) => void;
  /** Stores result metadata and ends the job as `done`. */
  conversionSucceeded: (result: ResultInfo) => void;
  /** Ends the job as `failed` (with a message) or `cancelled`. Keeps an earlier result. */
  conversionEnded: (status: "failed" | "cancelled", message?: string) => void;
  /** Returns to the empty upload screen. */
  reset: () => void;
}

export type ConverterStore = ConverterState & ConverterActions;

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
      setMode: (mode) => set({ options: MODE_PRESETS[mode].options }, false, "converter/setMode"),
      updateOptions: (changes) =>
        set((state) => ({ options: { ...state.options, ...changes } }), false, "converter/updateOptions"),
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
      reset: () => set(initialState(), false, "converter/reset"),
    }),
    { name: "converter", enabled: process.env.NODE_ENV === "development" },
  ),
);
