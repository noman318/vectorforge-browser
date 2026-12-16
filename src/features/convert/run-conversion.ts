import {
  ConversionFailure,
  startConversion,
  type ConversionHandle,
} from "@/features/convert/convert-client";
import { setResultSvg } from "@/features/convert/result-svg";
import { getSourceBlob } from "@/features/upload/source-blob";
import { countShapes } from "@/lib/svg/count-shapes";
import { markConverting, markFinished, saveResult } from "@/storage/conversions";
import { isJobRunning, useConverterStore } from "@/store/converter-store";
import { useHistoryStore } from "@/store/history-store";

/** The running job, so the Cancel button can stop it. */
let running: ConversionHandle | null = null;

/**
 * The conversion flow: run the worker with the current settings, show the
 * result, then record the outcome in IndexedDB. Storage failures never
 * block a conversion; the image's save status already tells the user
 * whether this session is being remembered.
 */
export async function runConversion(): Promise<void> {
  const converter = useConverterStore.getState();
  const { source, options, recordId } = converter;
  // SVG files are edited, never traced (AGENTS.md §4.1).
  if (!source || source.format === "svg" || isJobRunning(converter.jobStatus) || running) return;
  const image = getSourceBlob(source.id);
  if (!image) return;

  converter.conversionStarted();
  if (recordId) await markConverting(recordId, options).catch(() => undefined);

  // A new image may have been uploaded while the record was being updated.
  if (useConverterStore.getState().source?.id !== source.id) return;

  const handle = startConversion(image, options, (stage) => converter.stageReached(stage));
  running = handle;
  try {
    const output = await handle.result;
    const resultId = crypto.randomUUID();
    setResultSvg(resultId, output.svg);
    converter.conversionSucceeded({
      id: resultId,
      width: output.width,
      height: output.height,
      bytes: new Blob([output.svg]).size,
      shapes: countShapes(output.svg),
      ms: output.ms,
    });
    if (recordId) {
      await saveResult(recordId, output.svg, {
        width: output.width,
        height: output.height,
        ms: output.ms,
      }).catch(() => undefined);
    }
  } catch (error) {
    const failure =
      error instanceof ConversionFailure
        ? error
        : new ConversionFailure("failed", "The conversion failed.");
    const status = failure.reason === "cancelled" ? "cancelled" : "failed";
    converter.conversionEnded(status, failure.message);
    if (recordId) await markFinished(recordId, status, failure.message).catch(() => undefined);
  } finally {
    running = null;
  }
  await useHistoryStore.getState().refresh();
}

/** Stops the running conversion immediately (terminates the worker). */
export function cancelConversion(): void {
  running?.cancel();
}
