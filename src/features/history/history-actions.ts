/**
 * Recent conversions (AGENTS.md §4.6): reopen, download, delete, clear all
 * and the recent-items limit. Storage failures are returned as user-facing
 * messages; they never throw into components.
 */
import { setResultSvg } from "@/features/convert/result-svg";
import { downloadBlob, svgFileName } from "@/features/download/download";
import { setSavedEdits } from "@/features/editor/saved-edits";
import { setSourceBlob } from "@/features/upload/source-blob";
import { MODE_PRESETS } from "@/lib/config/presets";
import { countShapes } from "@/lib/svg/count-shapes";
import {
  clearConversions,
  deleteConversion,
  loadConversion,
  readStoredBlob,
  trimConversions,
} from "@/storage/conversions";
import type { ConversionRecord } from "@/storage/schemas";
import { isJobRunning, useConverterStore, type ResultInfo } from "@/store/converter-store";
import { useHistoryStore } from "@/store/history-store";
import { usePreferencesStore } from "@/store/preferences-store";

const refresh = () => useHistoryStore.getState().refresh();

/** The SVG a record's download gives: its edits, else its result, else an opened SVG file. */
export function downloadableSvgBlobId(record: ConversionRecord): string | null {
  if (record.edited) return record.edited.blobId;
  if (record.result) return record.result.blobId;
  return record.original.format === "svg" ? record.original.blobId : null;
}

/**
 * Opens a saved record in the converter: its image, settings, latest result
 * and saved edits. Resolves with an error message, or `null` on success.
 */
export async function openConversion(id: string): Promise<string | null> {
  if (isJobRunning(useConverterStore.getState().jobStatus)) {
    return "Cancel the running conversion before opening another image.";
  }
  let loaded;
  try {
    loaded = await loadConversion(id);
  } catch {
    await refresh();
    return "This saved item could not be opened.";
  }
  const { record } = loaded;

  const sourceId = crypto.randomUUID();
  setSourceBlob(sourceId, loaded.original);
  let result: ResultInfo | null = null;
  if (record.result && loaded.result !== null) {
    result = {
      id: crypto.randomUUID(),
      width: record.result.width,
      height: record.result.height,
      bytes: record.result.bytes,
      shapes: countShapes(loaded.result),
      ms: record.result.ms,
    };
    setResultSvg(result.id, loaded.result);
  }
  // Edits belong to the document the editor opens: the result, or the SVG file itself.
  const editsKey = record.original.format === "svg" ? sourceId : result?.id;
  if (loaded.edited !== null && editsKey) setSavedEdits(editsKey, loaded.edited);

  useConverterStore.getState().recordOpened({
    source: {
      id: sourceId,
      name: record.name,
      format: record.original.format,
      width: record.original.width,
      height: record.original.height,
      mimeType: record.original.mimeType,
      bytes: record.original.bytes,
      originalBytes: record.original.originalBytes,
    },
    recordId: record.id,
    options: record.settings ?? MODE_PRESETS[usePreferencesStore.getState().defaultMode].options,
    result,
  });
  return null;
}

/** Downloads a record's SVG (see `downloadableSvgBlobId`). Resolves with an error message or `null`. */
export async function downloadConversion(record: ConversionRecord): Promise<string | null> {
  const blobId = downloadableSvgBlobId(record);
  if (!blobId) return "This item has no SVG yet.";
  try {
    const blob = await readStoredBlob(blobId);
    downloadBlob(new Blob([blob], { type: "image/svg+xml" }), svgFileName(record.name));
    return null;
  } catch {
    return "The SVG could not be read from browser storage.";
  }
}

export async function deleteItem(id: string): Promise<string | null> {
  try {
    await deleteConversion(id);
    useConverterStore.getState().recordsDeleted([id]);
    return null;
  } catch {
    return "The item could not be deleted.";
  } finally {
    await refresh();
  }
}

/** Deletes every record and blob (AGENTS.md §4.6). */
export async function clearAll(): Promise<string | null> {
  try {
    await clearConversions();
    useConverterStore.getState().recordsDeleted("all");
    return null;
  } catch {
    return "Browser storage could not be cleared.";
  } finally {
    await refresh();
  }
}

/** Changes the recent-items limit and applies it now, deleting the oldest items beyond it. */
export async function setRecentItemsLimit(limit: number): Promise<string | null> {
  const preferences = usePreferencesStore.getState();
  preferences.setRecentItemsLimit(limit);
  try {
    const deleted = await trimConversions(usePreferencesStore.getState().recentItemsLimit);
    useConverterStore.getState().recordsDeleted(deleted);
    return null;
  } catch {
    return "Older items could not be removed.";
  } finally {
    await refresh();
  }
}
