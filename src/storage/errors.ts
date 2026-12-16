/**
 * Storage failures, reduced to the cases the UI explains differently
 * (AGENTS.md §5, rule 3).
 */
export type StorageErrorCode =
  /** IndexedDB is missing or blocked (private browsing, blocked site data). */
  | "unavailable"
  /** The browser's storage quota is used up (`QuotaExceededError`). */
  | "quota-exceeded"
  /** Any other failed read or write. */
  | "failed";

export class StorageError extends Error {
  readonly code: StorageErrorCode;

  constructor(code: StorageErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "StorageError";
    this.code = code;
  }
}

/** Maps anything thrown by IndexedDB to a `StorageError`. */
export function toStorageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "QuotaExceededError") {
    return new StorageError("quota-exceeded", "Browser storage is full.", { cause: error });
  }
  if (name === "SecurityError" || name === "InvalidStateError") {
    return new StorageError("unavailable", "Browser storage is not available.", { cause: error });
  }
  return new StorageError("failed", "A browser storage operation failed.", { cause: error });
}
