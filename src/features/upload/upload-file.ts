import { importInWorker } from "@/features/upload/import-client";
import { setSourceBlob } from "@/features/upload/source-blob";
import { UploadError } from "@/lib/processing/upload-error";
import { saveUpload } from "@/storage/conversions";
import { toStorageError } from "@/storage/errors";
import { requestPersistentStorage } from "@/storage/quota";
import { useConverterStore } from "@/store/converter-store";
import { useHistoryStore } from "@/store/history-store";
import { usePreferencesStore } from "@/store/preferences-store";

/** Persistent storage is requested at most once per page load. */
let persistenceRequested = false;

/**
 * The upload flow: validate and re-encode the file in the import worker,
 * show it, then save it to IndexedDB. A failed save never blocks working on
 * the image — the UI only says that it was not remembered.
 */
export async function uploadFile(file: File): Promise<void> {
  const converter = useConverterStore.getState();
  if (converter.uploadStatus === "importing") return;
  converter.importStarted();

  let image;
  try {
    image = await importInWorker(file);
  } catch (error) {
    converter.importFailed(
      error instanceof UploadError
        ? { code: error.code, message: error.message }
        : { code: "failed", message: "Something went wrong while reading this image." },
    );
    return;
  }

  const sourceId = crypto.randomUUID();
  setSourceBlob(sourceId, image.blob);
  converter.importSucceeded({
    id: sourceId,
    name: file.name,
    format: image.format,
    width: image.width,
    height: image.height,
    mimeType: image.mimeType,
    bytes: image.blob.size,
    originalBytes: image.originalBytes,
  });

  const history = useHistoryStore.getState();
  try {
    const record = await saveUpload(
      {
        name: file.name,
        blob: image.blob,
        image: {
          format: image.format,
          mimeType: image.mimeType,
          width: image.width,
          height: image.height,
          originalBytes: image.originalBytes,
        },
      },
      usePreferencesStore.getState().recentItemsLimit,
    );
    converter.sourceSaved(sourceId, record.id);
  } catch (error) {
    const reason = toStorageError(error).code;
    converter.sourceSaveFailed(sourceId, reason);
    if (reason === "unavailable") history.markUnavailable();
    else await history.refresh();
    return;
  }

  // After the first saved item, ask the browser not to evict our data
  // (AGENTS.md §4.6). Not awaited: Firefox shows a permission prompt and the
  // promise stays pending until the user answers.
  if (!persistenceRequested && !history.persisted) {
    persistenceRequested = true;
    void requestPersistentStorage().then(() => history.refresh());
  }
  await history.refresh();
}
