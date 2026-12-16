import type {
  ConversionErrorCode,
  ConversionOptions,
  ConversionStage,
} from "@/types/conversion";

/**
 * Main thread → convert worker (AGENTS.md §6). The image is the stored,
 * re-encoded original, transferred as an `ArrayBuffer`. `previewBackground`
 * is added in Phase 3.
 */
export type ConvertRequest = {
  type: "convert";
  id: string;
  image: ArrayBuffer;
  options: ConversionOptions;
};

/** Convert worker → main thread. */
export type ConvertResponse =
  | { type: "status"; id: string; stage: ConversionStage }
  | { type: "done"; id: string; svg: string; width: number; height: number; ms: number }
  | { type: "error"; id: string; code: ConversionErrorCode; message: string };
