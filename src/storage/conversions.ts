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
  blobEntrySchema,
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
  // Read the bytes first: awaiting anything else inside a transaction commits it early.
  const blobEntry = await toEntry(blobId, upload.blob);

  await withTransaction([STORE_CONVERSIONS, STORE_BLOBS], "readwrite", async (tx) => {
    const conversions = tx.objectStore(STORE_CONVERSIONS);
    const blobs = tx.objectStore(STORE_BLOBS);
    await requestResult(blobs.add(blobEntry));
    await requestResult(conversions.add(record));

    // The new record is never trimmed, even on a timestamp tie.
    await deleteOldest(conversions, blobs, keepLatest, record.id);
    return null;
  });
  return record;
}

/**
 * Deletes the oldest records (with their blobs) so at most `keepLatest`
 * remain; `keep` is never deleted and counts towards the limit. Returns
 * the IDs it deleted.
 */
async function deleteOldest(
  conversions: IDBObjectStore,
  blobs: IDBObjectStore,
  keepLatest: number,
  keep?: string,
): Promise<string[]> {
  // Keys in ascending `createdAt` order.
  const ids = await requestResult(conversions.index("createdAt").getAllKeys());
  const others = ids.filter((id) => id !== keep);
  const room = Math.max(1, keepLatest) - (keep === undefined ? 0 : 1);
  const excess = others.slice(0, Math.max(0, others.length - room)).map(String);
  for (const id of excess) {
    await deleteRecordAndBlobs(conversions, blobs, id);
  }
  return excess;
}

/** Applies a (lowered) recent-items limit now. Resolves with the IDs of the deleted records. */
export function trimConversions(keepLatest: number): Promise<string[]> {
  return withTransaction([STORE_CONVERSIONS, STORE_BLOBS], "readwrite", (tx) =>
    deleteOldest(tx.objectStore(STORE_CONVERSIONS), tx.objectStore(STORE_BLOBS), keepLatest),
  );
}

/** Deletes one record and all its blobs. */
export function deleteConversion(id: string): Promise<void> {
  return withTransaction([STORE_CONVERSIONS, STORE_BLOBS], "readwrite", async (tx) => {
    await deleteRecordAndBlobs(tx.objectStore(STORE_CONVERSIONS), tx.objectStore(STORE_BLOBS), id);
    return null;
  }).then(() => undefined);
}

/**
 * Deletes every record and every blob, including any left without a record
 * (AGENTS.md §4.6: Clear all removes everything).
 */
export function clearConversions(): Promise<void> {
  return withTransaction([STORE_CONVERSIONS, STORE_BLOBS], "readwrite", async (tx) => {
    await requestResult(tx.objectStore(STORE_CONVERSIONS).clear());
    await requestResult(tx.objectStore(STORE_BLOBS).clear());
    return null;
  }).then(() => undefined);
}

/** A record with the contents of its blobs, for reopening it. */
export interface LoadedConversion {
  record: ConversionRecord;
  original: Blob;
  /** Traced SVG markup, if the record has a result. */
  result: string | null;
  /** Edited SVG markup, if the record has edits. */
  edited: string | null;
}

/** Reads one record and its blobs. Rejects with `StorageError` when any part is missing. */
export function loadConversion(id: string): Promise<LoadedConversion> {
  return withTransaction([STORE_CONVERSIONS, STORE_BLOBS], "readonly", async (tx) => {
    const record = await readRecord(tx.objectStore(STORE_CONVERSIONS), id);
    const blobs = tx.objectStore(STORE_BLOBS);
    const original = await readBlob(blobs, record.original.blobId);
    const result = record.result ? await readBlob(blobs, record.result.blobId) : null;
    const edited = record.edited ? await readBlob(blobs, record.edited.blobId) : null;
    return { record, original, result, edited };
  }).then(async ({ record, original, result, edited }) => ({
    record,
    original,
    // Text is read after the transaction: awaiting it inside would commit it early.
    result: result ? await result.text() : null,
    edited: edited ? await edited.text() : null,
  }));
}

/** Reads one blob (an original, result or edits) by ID. */
export function readStoredBlob(blobId: string): Promise<Blob> {
  return withTransaction([STORE_BLOBS], "readonly", (tx) => readBlob(tx.objectStore(STORE_BLOBS), blobId));
}

async function readBlob(blobs: IDBObjectStore, blobId: string): Promise<Blob> {
  const parsed = blobEntrySchema.safeParse(await requestResult(blobs.get(blobId)));
  if (!parsed.success) throw new StorageError("failed", "A saved file could not be read.");
  const entry = parsed.data;
  return "bytes" in entry ? new Blob([entry.bytes], { type: entry.type }) : entry.blob;
}

/** The `blobs` store entry for `blob` (see `blobEntrySchema`). */
async function toEntry(id: string, blob: Blob): Promise<BlobEntry> {
  return { id, bytes: await blob.arrayBuffer(), type: blob.type };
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
export async function saveResult(
  id: string,
  svg: string,
  meta: Omit<StoredResult, "blobId" | "bytes">,
): Promise<void> {
  const blob = new Blob([svg], { type: "image/svg+xml" });
  const blobEntry = await toEntry(crypto.randomUUID(), blob);
  await withTransaction([STORE_CONVERSIONS, STORE_BLOBS], "readwrite", async (tx) => {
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
  });
}

/**
 * Stores the edited SVG of a record, replacing earlier edits, in one
 * transaction. `svg` is serialised from the editor model, which was built
 * from sanitised markup and only takes validated values.
 */
export async function saveEdits(id: string, svg: string): Promise<StoredEdits> {
  const blob = new Blob([svg], { type: "image/svg+xml" });
  const blobEntry = await toEntry(crypto.randomUUID(), blob);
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
