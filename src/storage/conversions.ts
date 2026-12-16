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
import {
  MAX_NAME_LENGTH,
  conversionRecordSchema,
  recordBlobRefsSchema,
  type BlobEntry,
  type ConversionRecord,
  type StoredImage,
} from "@/storage/schemas";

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
    for (const item of raw) {
      const parsed = conversionRecordSchema.safeParse(item);
      if (parsed.success) records.push(parsed.data);
      else skipped += 1;
    }
    if (skipped > 0) {
      console.warn(`[storage] Skipped ${skipped} invalid conversion record(s).`);
    }
    records.sort((a, b) => b.createdAt - a.createdAt);
    return { records, skipped };
  });
}

/** Deletes one record and its blobs inside the caller's transaction. */
async function deleteRecordAndBlobs(
  conversions: IDBObjectStore,
  blobs: IDBObjectStore,
  id: IDBValidKey,
): Promise<void> {
  const raw: unknown = await requestResult(conversions.get(id));
  const refs = recordBlobRefsSchema.safeParse(raw);
  const blobId = refs.success ? refs.data.original?.blobId : undefined;
  if (blobId) await requestResult(blobs.delete(blobId));
  await requestResult(conversions.delete(id));
}
