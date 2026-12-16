/**
 * Conversion records and their blobs (AGENTS.md §5). Every function rejects
 * with `StorageError` on failure.
 */
import {
  STORE_BLOBS,
  STORE_CONVERSIONS,
  requestResult,
  withTransaction,
} from "@/storage/db";
import { JOB_LIMITS } from "@/lib/config/limits";
import { StorageError } from "@/storage/errors";
import {
  MAX_NAME_LENGTH,
  conversionRecordSchema,
  recordBlobRefsSchema,
  type BlobEntry,
  type ConversionRecord,
  type StoredEdits,
  type StoredImage,
  type StoredResult,
} from "@/storage/schemas";
import type { ConversionOptions } from "@/types/conversion";

/**
 * A record still `converting` this long after its last update belongs to a
 * tab that closed mid-conversion (a live one would have timed out).
 */
const INTERRUPTED_AFTER_MS = JOB_LIMITS.timeoutMs + 30_000;

export interface NewUpload {
  name: string;
  blob: Blob;
  image: Omit<StoredImage, "blobId" | "bytes">;
}

/**
 * Stores an uploaded image as a new record plus its blob, then deletes the
 * oldest records (with their blobs) beyond `keepLatest`. Everything happens
 * in one transaction: on failure (e.g. quota exceeded) nothing is written.
 */
export async function saveUpload(upload: NewUpload, keepLatest: number): Promise<ConversionRecord> {
  const now = Date.now();
  const blobId = crypto.randomUUID();
  const record: ConversionRecord = {
    id: crypto.randomUUID(),
    name: upload.name.slice(0, MAX_NAME_LENGTH),
    createdAt: now,
    updatedAt: now,
    status: "uploaded",
    original: { ...upload.image, blobId, bytes: upload.blob.size },
  };
  const blobEntry: BlobEntry = { id: blobId, blob: upload.blob };

  await withTransaction([STORE_CONVERSIONS, STORE_BLOBS], "readwrite", async (tx) => {
    const conversions = tx.objectStore(STORE_CONVERSIONS);
    const blobs = tx.objectStore(STORE_BLOBS);
    await requestResult(blobs.add(blobEntry));
    await requestResult(conversions.add(record));

    // Other records' keys in ascending `createdAt` order; the newest are kept
    // next to the new record (which is never trimmed, even on a timestamp tie).
    const ids = await requestResult(conversions.index("createdAt").getAllKeys());
    const others = ids.filter((id) => id !== record.id);
    const excess = others.slice(0, Math.max(0, others.length - (Math.max(1, keepLatest) - 1)));
    for (const id of excess) {
      await deleteRecordAndBlobs(conversions, blobs, id);
    }
    return null;
  });
  return record;
}

export interface ConversionList {
  /** Valid records, newest first. */
  records: ConversionRecord[];
  /** Stored records that failed validation and were left out. */
  skipped: number;
}

/** Reads all records, skipping (and counting) any that fail validation. */
export function listConversions(): Promise<ConversionList> {
  return withTransaction([STORE_CONVERSIONS], "readonly", async (tx) => {
    const raw: unknown[] = await requestResult(tx.objectStore(STORE_CONVERSIONS).getAll());
    const records: ConversionRecord[] = [];
    let skipped = 0;
    const now = Date.now();
    for (const item of raw) {
      const parsed = conversionRecordSchema.safeParse(item);
      if (!parsed.success) {
        skipped += 1;
        continue;
      }
      const record = parsed.data;
      const stale = record.status === "converting" && now - record.updatedAt > INTERRUPTED_AFTER_MS;
      records.push(stale ? { ...record, status: "interrupted" } : record);
    }
    if (skipped > 0) {
      console.warn(`[storage] Skipped ${skipped} invalid conversion record(s).`);
    }
    records.sort((a, b) => b.createdAt - a.createdAt);
    return { records, skipped };
  });
}

/** Marks a record as converting with `settings`. */
export function markConverting(id: string, settings: ConversionOptions): Promise<void> {
  return updateRecord(id, (record) => ({
    ...record,
    status: "converting",
    settings,
    errorMessage: undefined,
  }));
}

/**
 * Stores a conversion result (already sanitised) and marks the record done,
 * replacing any earlier result blob — all in one transaction. Edits of the
 * earlier result are deleted with it: they belong to that result.
 */
export function saveResult(
  id: string,
  svg: string,
  meta: Omit<StoredResult, "blobId" | "bytes">,
): Promise<void> {
  const blob = new Blob([svg], { type: "image/svg+xml" });
  const blobEntry: BlobEntry = { id: crypto.randomUUID(), blob };
  return withTransaction([STORE_CONVERSIONS, STORE_BLOBS], "readwrite", async (tx) => {
    const conversions = tx.objectStore(STORE_CONVERSIONS);
    const blobs = tx.objectStore(STORE_BLOBS);
    const record = await readRecord(conversions, id);
    if (record.result) await requestResult(blobs.delete(record.result.blobId));
    if (record.edited) await requestResult(blobs.delete(record.edited.blobId));
    await requestResult(blobs.add(blobEntry));
    const updated: ConversionRecord = {
      ...record,
      status: "done",
      updatedAt: Date.now(),
      result: { ...meta, blobId: blobEntry.id, bytes: blob.size },
      errorMessage: undefined,
    };
    delete updated.edited;
    await requestResult(conversions.put(updated));
    return null;
  }).then(() => undefined);
}

/**
 * Stores the edited SVG of a record, replacing earlier edits, in one
 * transaction. `svg` is serialised from the editor model, which was built
 * from sanitised markup and only takes validated values.
 */
export function saveEdits(id: string, svg: string): Promise<StoredEdits> {
  const blob = new Blob([svg], { type: "image/svg+xml" });
  const blobEntry: BlobEntry = { id: crypto.randomUUID(), blob };
  const edited: StoredEdits = { blobId: blobEntry.id, bytes: blob.size, savedAt: Date.now() };
  return withTransaction([STORE_CONVERSIONS, STORE_BLOBS], "readwrite", async (tx) => {
    const conversions = tx.objectStore(STORE_CONVERSIONS);
    const blobs = tx.objectStore(STORE_BLOBS);
    const record = await readRecord(conversions, id);
    if (record.edited) await requestResult(blobs.delete(record.edited.blobId));
    await requestResult(blobs.add(blobEntry));
    await requestResult(conversions.put({ ...record, updatedAt: edited.savedAt, edited }));
    return edited;
  });
}

/** Records a failed or cancelled attempt. An earlier result is kept. */
export function markFinished(
  id: string,
  status: "failed" | "cancelled",
  errorMessage?: string,
): Promise<void> {
  return updateRecord(id, (record) => ({
    ...record,
    status,
    errorMessage: errorMessage?.slice(0, 500),
  }));
}

async function readRecord(conversions: IDBObjectStore, id: string): Promise<ConversionRecord> {
  const raw: unknown = await requestResult(conversions.get(id));
  const parsed = conversionRecordSchema.safeParse(raw);
  if (!parsed.success) throw new StorageError("failed", "The saved conversion could not be read.");
  return parsed.data;
}

function updateRecord(
  id: string,
  change: (record: ConversionRecord) => ConversionRecord,
): Promise<void> {
  return withTransaction([STORE_CONVERSIONS], "readwrite", async (tx) => {
    const conversions = tx.objectStore(STORE_CONVERSIONS);
    const record = await readRecord(conversions, id);
    const updated = { ...change(record), updatedAt: Date.now() };
    // Drop keys explicitly cleared with `undefined`.
    for (const key of Object.keys(updated) as (keyof ConversionRecord)[]) {
      if (updated[key] === undefined) delete updated[key];
    }
    await requestResult(conversions.put(updated));
    return null;
  }).then(() => undefined);
}

/** Deletes one record and its blobs inside the caller's transaction. */
async function deleteRecordAndBlobs(
  conversions: IDBObjectStore,
  blobs: IDBObjectStore,
  id: IDBValidKey,
): Promise<void> {
  const raw: unknown = await requestResult(conversions.get(id));
  const refs = recordBlobRefsSchema.safeParse(raw);
  if (refs.success) {
    const { original, result, edited } = refs.data;
    for (const blobId of [original?.blobId, result?.blobId, edited?.blobId]) {
      if (blobId) await requestResult(blobs.delete(blobId));
    }
  }
  await requestResult(conversions.delete(id));
}
