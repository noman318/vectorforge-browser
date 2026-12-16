/**
 * Converter store — the current session on the converter screen.
 *
 * Owns: the upload status and its error, metadata of the image being worked
 * on, and whether that image was saved to browser storage. Phase 2 adds the
 * conversion job state here.
 *
 * Must NOT own: the image itself (`Blob`), object URLs or workers. The
 * current image's blob lives in `src/features/upload/source-blob.ts`, keyed
 * by `source.id`. Not persisted: saved images live in IndexedDB.
 *
 * Used by: the drop zone, the source preview and the upload flow
 * (`src/features/upload/upload-file.ts`).
 */
import { create } from "zustand";
import { devtools } from "zustand/middleware";

import type { UploadErrorCode } from "@/lib/processing/upload-error";
import type { StorageErrorCode } from "@/storage/errors";
import type { RasterFormat, StoredImageType } from "@/types/conversion";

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
  /** Returns to the empty upload screen. */
  reset: () => void;
}

export type ConverterStore = ConverterState & ConverterActions;

const INITIAL_STATE: ConverterState = {
  uploadStatus: "idle",
  uploadError: null,
  source: null,
  saveStatus: "idle",
  recordId: null,
};

export const useConverterStore = create<ConverterStore>()(
  devtools(
    (set) => ({
      ...INITIAL_STATE,
      importStarted: () =>
        set({ uploadStatus: "importing", uploadError: null }, false, "converter/importStarted"),
      importSucceeded: (source) =>
        set(
          { uploadStatus: "ready", uploadError: null, source, saveStatus: "saving", recordId: null },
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
      reset: () => set(INITIAL_STATE, false, "converter/reset"),
    }),
    { name: "converter", enabled: process.env.NODE_ENV === "development" },
  ),
);
