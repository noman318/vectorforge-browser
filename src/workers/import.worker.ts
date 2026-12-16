/**
 * Import worker entry point: validates, decodes and re-encodes one upload
 * off the main thread. Logic lives in `src/lib/processing/import-image.ts`.
 */
import { importImage } from "@/lib/processing/import-image";
import { UploadError } from "@/lib/processing/upload-error";
import type { ImportRequest, ImportResponse } from "@/workers/import-messages";

// The project compiles against the DOM lib; narrow `self` to what a
// dedicated worker actually offers instead of pulling in the webworker lib.
const scope = self as unknown as {
  postMessage(message: ImportResponse): void;
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
};

function isImportRequest(data: unknown): data is ImportRequest {
  if (typeof data !== "object" || data === null) return false;
  const message = data as Record<string, unknown>;
  return message.type === "import" && typeof message.id === "string" && message.file instanceof Blob;
}

scope.addEventListener("message", (event) => {
  const request = event.data;
  if (!isImportRequest(request)) return;

  importImage(request.file).then(
    (image) => scope.postMessage({ type: "done", id: request.id, ...image }),
    (error: unknown) => {
      if (error instanceof UploadError) {
        scope.postMessage({ type: "error", id: request.id, code: error.code, message: error.message });
      } else {
        scope.postMessage({
          type: "error",
          id: request.id,
          code: "failed",
          message: "Something went wrong while reading this image.",
        });
      }
    },
  );
});
