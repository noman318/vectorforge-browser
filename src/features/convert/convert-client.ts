import { JOB_LIMITS } from "@/lib/config/limits";
import {
  CONVERSION_ERROR_CODES,
  CONVERSION_STAGES,
  type ConversionErrorCode,
  type ConversionOptions,
  type ConversionStage,
} from "@/types/conversion";
import type { ConvertRequest, ConvertResponse } from "@/workers/convert-messages";

export type ConvertedSvg = Omit<Extract<ConvertResponse, { type: "done" }>, "type" | "id">;

/** Why a conversion ended without a result. */
export type ConversionFailureReason = ConversionErrorCode | "cancelled" | "timeout";

export class ConversionFailure extends Error {
  readonly reason: ConversionFailureReason;

  constructor(reason: ConversionFailureReason, message: string) {
    super(message);
    this.name = "ConversionFailure";
    this.reason = reason;
  }
}

export interface ConversionHandle {
  /** Resolves with the SVG; rejects with `ConversionFailure`. */
  result: Promise<ConvertedSvg>;
  /** Terminates the worker immediately; `result` rejects with `cancelled`. */
  cancel: () => void;
}

/**
 * Main-thread client for `src/workers/convert.worker.ts` (AGENTS.md §6).
 *
 * The worker is reused between successful jobs so the WebAssembly module
 * stays compiled. Cancel, timeout and crashes terminate it; the next job
 * gets a fresh one. Only one job runs at a time.
 */
let worker: Worker | null = null;
let busy = false;

function getWorker(): Worker {
  if (!worker) {
    // Keep this exact `new Worker(new URL(...))` shape so the bundler compiles it.
    worker = new Worker(new URL("../../workers/convert.worker.ts", import.meta.url), {
      type: "module",
    });
  }
  return worker;
}

function discardWorker(): void {
  worker?.terminate();
  worker = null;
}

function isResponse(data: unknown, id: string): data is ConvertResponse {
  if (typeof data !== "object" || data === null) return false;
  const message = data as Record<string, unknown>;
  if (message.id !== id) return false;
  switch (message.type) {
    case "status":
      return (CONVERSION_STAGES as readonly unknown[]).includes(message.stage);
    case "done":
      return (
        typeof message.svg === "string" &&
        typeof message.width === "number" &&
        typeof message.height === "number" &&
        typeof message.ms === "number"
      );
    case "error":
      return (
        typeof message.message === "string" &&
        (CONVERSION_ERROR_CODES as readonly unknown[]).includes(message.code)
      );
    default:
      return false;
  }
}

export function isConversionRunning(): boolean {
  return busy;
}

/**
 * Starts converting `image`. `onStage` is called as the worker reaches each
 * stage. Throws synchronously if a conversion is already running.
 */
export function startConversion(
  image: Blob,
  options: ConversionOptions,
  onStage: (stage: ConversionStage) => void,
): ConversionHandle {
  if (busy) throw new Error("A conversion is already running.");
  busy = true;

  const id = crypto.randomUUID();
  let finished = false;
  let settle: ((failure: ConversionFailure | null, value?: ConvertedSvg) => void) | null = null;

  const result = new Promise<ConvertedSvg>((resolve, reject) => {
    const target = getWorker();

    const finish = (failure: ConversionFailure | null, value?: ConvertedSvg) => {
      if (finished) return;
      finished = true;
      busy = false;
      clearTimeout(timer);
      target.removeEventListener("message", onMessage);
      target.removeEventListener("error", onError);
      if (failure) reject(failure);
      else if (value) resolve(value);
    };
    settle = finish;

    const timer = setTimeout(() => {
      discardWorker();
      finish(
        new ConversionFailure(
          "timeout",
          `The conversion took longer than ${JOB_LIMITS.timeoutMs / 1000} seconds and was stopped. Try lower detail or fewer colours.`,
        ),
      );
    }, JOB_LIMITS.timeoutMs);

    const onMessage = (event: MessageEvent<unknown>) => {
      const response = event.data;
      if (!isResponse(response, id)) return;
      if (response.type === "status") onStage(response.stage);
      else if (response.type === "error") finish(new ConversionFailure(response.code, response.message));
      else {
        finish(null, { svg: response.svg, width: response.width, height: response.height, ms: response.ms });
      }
    };

    const onError = () => {
      discardWorker();
      finish(new ConversionFailure("failed", "The conversion stopped unexpectedly."));
    };

    target.addEventListener("message", onMessage);
    target.addEventListener("error", onError);

    image.arrayBuffer().then(
      (buffer) => {
        if (finished) return;
        const request: ConvertRequest = { type: "convert", id, image: buffer, options };
        target.postMessage(request, [buffer]);
      },
      () => finish(new ConversionFailure("decode-failed", "The image could not be read.")),
    );
  });

  return {
    result,
    cancel: () => {
      // A finished job no longer owns the worker; a newer job may be using it.
      if (finished) return;
      discardWorker();
      settle?.(new ConversionFailure("cancelled", "Conversion cancelled."));
    },
  };
}
