/**
 * The single IndexedDB wrapper (AGENTS.md §5). Only modules in
 * `src/storage/` import this; components never touch IndexedDB directly.
 *
 * Database `vectorforge-browser`:
 *   - `conversions`: records (metadata, settings, status), keyPath `id`,
 *     index `createdAt`. No binary data.
 *   - `blobs`: `{ id, blob }` for original images and results, keyPath `id`.
 */
import { StorageError, toStorageError } from "@/storage/errors";

export const DB_NAME = "vectorforge-browser";
export const STORE_CONVERSIONS = "conversions";
export const STORE_BLOBS = "blobs";
export type StoreName = typeof STORE_CONVERSIONS | typeof STORE_BLOBS;

/**
 * Schema migrations, keyed by the version they upgrade to. Changing stores
 * or indexes means adding the next entry here; never edit a shipped one
 * (AGENTS.md §5, rule 6). `DB_VERSION` follows from the highest key.
 */
const MIGRATIONS: Record<number, (db: IDBDatabase, tx: IDBTransaction) => void> = {
  1: (db) => {
    const conversions = db.createObjectStore(STORE_CONVERSIONS, { keyPath: "id" });
    conversions.createIndex("createdAt", "createdAt");
    db.createObjectStore(STORE_BLOBS, { keyPath: "id" });
  },
};

export const DB_VERSION = Math.max(...Object.keys(MIGRATIONS).map(Number));

/** Some browsers never answer `open()` when storage is disabled. */
const OPEN_TIMEOUT_MS = 10_000;

let databasePromise: Promise<IDBDatabase> | null = null;

function openOnce(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      // Reading `indexedDB` itself throws when site data is blocked.
      if (typeof indexedDB === "undefined") {
        throw new StorageError("unavailable", "Browser storage is not available.");
      }
      request = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (error) {
      reject(error instanceof StorageError ? error : unavailable(error));
      return;
    }

    const timer = setTimeout(() => reject(unavailable()), OPEN_TIMEOUT_MS);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const tx = request.transaction;
      if (!tx) return;
      for (let version = event.oldVersion + 1; version <= DB_VERSION; version++) {
        MIGRATIONS[version]?.(db, tx);
      }
    };
    request.onsuccess = () => {
      clearTimeout(timer);
      const db = request.result;
      // Another tab is upgrading the schema: close so it is not blocked, and
      // reopen (with the new version) on the next access.
      db.onversionchange = () => {
        db.close();
        databasePromise = null;
      };
      db.onclose = () => {
        databasePromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      clearTimeout(timer);
      reject(unavailable(request.error));
    };
  });
}

function unavailable(cause?: unknown): StorageError {
  return new StorageError("unavailable", "Browser storage is not available.", { cause });
}

/** Opens (once) and returns the database. Rejects with `StorageError`. */
export function openDatabase(): Promise<IDBDatabase> {
  if (!databasePromise) {
    databasePromise = openOnce();
    // Allow a retry after a failure instead of caching the rejection.
    databasePromise.catch(() => {
      databasePromise = null;
    });
  }
  return databasePromise;
}

/** Promise for a single request; must be awaited inside its transaction. */
export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Runs `body` in one transaction and resolves with its result once the
 * transaction has committed. Any failure aborts the whole transaction, so a
 * record is never stored without its blob (or the other way round).
 *
 * `body` may only await IndexedDB requests of `tx`; awaiting anything else
 * lets the transaction auto-commit early.
 */
export async function withTransaction<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  body: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    let tx: IDBTransaction;
    try {
      tx = db.transaction(stores, mode);
    } catch (error) {
      reject(toStorageError(error));
      return;
    }

    let result: { value: T } | null = null;
    tx.oncomplete = () => {
      if (result) resolve(result.value);
      else reject(new StorageError("failed", "A browser storage operation did not finish."));
    };
    tx.onabort = () => reject(toStorageError(tx.error ?? new DOMException("Aborted", "AbortError")));

    body(tx).then(
      (value) => {
        result = { value };
      },
      (error: unknown) => {
        try {
          tx.abort();
        } catch {
          // Already finished or aborted.
        }
        reject(toStorageError(error));
      },
    );
  });
}
