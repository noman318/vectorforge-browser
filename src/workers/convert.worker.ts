/**
 * Convert worker entry point: runs one conversion at a time. Logic lives in
 * `src/lib/processing/convert.ts`. Cancel and timeout terminate this worker
 * from the main thread — the only reliable way to stop WebAssembly mid-trace.
 */
import { ConversionError, convertImage } from "@/lib/processing/convert";
import type { ConvertRequest, ConvertResponse } from "@/workers/convert-messages";
import { CONVERSION_MODES, LEVELS } from "@/types/conversion";

// See import.worker.ts: narrow `self` instead of using the webworker lib.
const scope = self as unknown as {
  postMessage(message: ConvertResponse): void;
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
};

function isConvertRequest(data: unknown): data is ConvertRequest {
  if (typeof data !== "object" || data === null) return false;
  const message = data as Record<string, unknown>;
  const options = message.options as Record<string, unknown> | null | undefined;
  return (
    message.type === "convert" &&
    typeof message.id === "string" &&
    message.image instanceof ArrayBuffer &&
    typeof options === "object" &&
    options !== null &&
    (CONVERSION_MODES as readonly unknown[]).includes(options.mode) &&
    typeof options.colors === "number" &&
    typeof options.threshold === "number" &&
    (LEVELS as readonly unknown[]).includes(options.detail) &&
    (LEVELS as readonly unknown[]).includes(options.smoothness)
  );
}

scope.addEventListener("message", (event) => {
  const request = event.data;
  if (!isConvertRequest(request)) return;
  const { id } = request;
  const started = performance.now();

  convertImage(new Blob([request.image]), request.options, (stage) =>
    scope.postMessage({ type: "status", id, stage }),
  ).then(
    (result) =>
      scope.postMessage({ type: "done", id, ...result, ms: Math.round(performance.now() - started) }),
    (error: unknown) => {
      if (error instanceof ConversionError) {
        scope.postMessage({ type: "error", id, code: error.code, message: error.message });
      } else {
        scope.postMessage({ type: "error", id, code: "failed", message: "The conversion failed." });
      }
    },
  );
});
