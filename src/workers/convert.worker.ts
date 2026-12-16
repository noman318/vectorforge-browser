/**
 * Convert worker entry point: runs one conversion at a time, and background
 * removal previews between conversions. Logic lives in
 * `src/lib/processing/convert.ts`. Cancel and timeout terminate this worker
 * from the main thread — the only reliable way to stop WebAssembly mid-trace.
 */
import { OPTION_RANGES } from "@/lib/config/limits";
import { ConversionError, convertImage, previewBackground } from "@/lib/processing/convert";
import type { ConvertRequest, ConvertResponse } from "@/workers/convert-messages";
import { CONVERSION_MODES, LEVELS } from "@/types/conversion";

// See import.worker.ts: narrow `self` instead of using the webworker lib.
const scope = self as unknown as {
  postMessage(message: ConvertResponse, transfer?: Transferable[]): void;
  addEventListener(type: "message", listener: (event: MessageEvent<unknown>) => void): void;
};

const inRange = (value: unknown, range: { min: number; max: number }) =>
  typeof value === "number" && value >= range.min && value <= range.max;

function isConvertRequest(data: unknown): data is ConvertRequest {
  if (typeof data !== "object" || data === null) return false;
  const message = data as Record<string, unknown>;
  if (typeof message.id !== "string" || !(message.image instanceof ArrayBuffer)) return false;
  if (message.type === "previewBackground") {
    return (
      (CONVERSION_MODES as readonly unknown[]).includes(message.mode) &&
      inRange(message.tolerance, OPTION_RANGES.backgroundTolerance)
    );
  }
  const options = message.options as Record<string, unknown> | null | undefined;
  return (
    message.type === "convert" &&
    typeof options === "object" &&
    options !== null &&
    (CONVERSION_MODES as readonly unknown[]).includes(options.mode) &&
    typeof options.colors === "number" &&
    typeof options.threshold === "number" &&
    (LEVELS as readonly unknown[]).includes(options.detail) &&
    (LEVELS as readonly unknown[]).includes(options.smoothness) &&
    typeof options.removeBackground === "boolean" &&
    inRange(options.backgroundTolerance, OPTION_RANGES.backgroundTolerance)
  );
}

function postError(id: string, error: unknown, fallback: string): void {
  if (error instanceof ConversionError) {
    scope.postMessage({ type: "error", id, code: error.code, message: error.message });
  } else {
    scope.postMessage({ type: "error", id, code: "failed", message: fallback });
  }
}

scope.addEventListener("message", (event) => {
  const request = event.data;
  if (!isConvertRequest(request)) return;
  const { id } = request;

  if (request.type === "previewBackground") {
    previewBackground(new Blob([request.image]), request.mode, request.tolerance).then(
      (preview) => {
        // A fresh copy owns its whole buffer, so it can be transferred.
        const pixels = preview.pixels.slice().buffer;
        scope.postMessage(
          {
            type: "preview",
            id,
            pixels,
            width: preview.width,
            height: preview.height,
            removed: preview.removal.removed,
            color: preview.removal.color,
          },
          [pixels],
        );
      },
      (error: unknown) => postError(id, error, "The preview could not be made."),
    );
    return;
  }

  const started = performance.now();
  convertImage(new Blob([request.image]), request.options, (stage) =>
    scope.postMessage({ type: "status", id, stage }),
  ).then(
    (result) =>
      scope.postMessage({ type: "done", id, ...result, ms: Math.round(performance.now() - started) }),
    (error: unknown) => postError(id, error, "The conversion failed."),
  );
});
