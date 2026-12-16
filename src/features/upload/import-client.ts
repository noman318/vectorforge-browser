import { JOB_LIMITS } from "@/lib/config/limits";
import { UPLOAD_ERROR_CODES, UploadError } from "@/lib/processing/upload-error";
import type { ImportRequest, ImportResponse } from "@/workers/import-messages";

export type ImportedImage = Omit<Extract<ImportResponse, { type: "done" }>, "type" | "id">;

/**
 * Main-thread client for `src/workers/import.worker.ts`.
 *
 * The worker is created on first use and reused. One import runs at a time
 * (the upload UI is disabled meanwhile). On timeout or a worker crash the
 * worker is terminated and a fresh one is created for the next import.
 */
let worker: Worker | null = null;

function getWorker(): Worker {
  if (!worker) {
    // Keep this exact `new Worker(new URL(...))` shape: it is what the bundler
    // recognises to compile the worker as its own entry point.
    worker = new Worker(new URL("../../workers/import.worker.ts", import.meta.url), {
      type: "module",
    });
  }
  return worker;
}

function discardWorker(): void {
  worker?.terminate();
  worker = null;
}

function isImportResponse(data: unknown, id: string): data is ImportResponse {
  if (typeof data !== "object" || data === null) return false;
  const message = data as Record<string, unknown>;
  if (message.id !== id) return false;
  if (message.type === "done") return message.blob instanceof Blob;
  if (message.type === "error") {
    return (
      typeof message.message === "string" &&
      (UPLOAD_ERROR_CODES as readonly unknown[]).includes(message.code)
    );
  }
  return false;
}

/**
 * Validates and re-encodes `file` in the import worker.
 *
 * @throws UploadError with the worker's reason, or `timeout` / `failed`.
 */
export function importInWorker(file: File): Promise<ImportedImage> {
  const id = crypto.randomUUID();
  const target = getWorker();

  return new Promise<ImportedImage>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      target.removeEventListener("message", onMessage);
      target.removeEventListener("error", onError);
    };

    const timer = setTimeout(() => {
      cleanup();
      discardWorker();
      reject(new UploadError("timeout", "Reading this image took too long and was stopped."));
    }, JOB_LIMITS.importTimeoutMs);

    const onMessage = (event: MessageEvent<unknown>) => {
      const response = event.data;
      if (!isImportResponse(response, id)) return;
      cleanup();
      if (response.type === "error") {
        reject(new UploadError(response.code, response.message));
        return;
      }
      resolve({
        format: response.format,
        width: response.width,
        height: response.height,
        blob: response.blob,
        mimeType: response.mimeType,
        originalBytes: response.originalBytes,
      });
    };

    const onError = () => {
      cleanup();
      discardWorker();
      reject(new UploadError("failed", "Something went wrong while reading this image."));
    };

    target.addEventListener("message", onMessage);
    target.addEventListener("error", onError);
    const request: ImportRequest = { type: "import", id, file };
    target.postMessage(request);
  });
}
