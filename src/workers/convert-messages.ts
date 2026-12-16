import type {
  ConversionErrorCode,
  ConversionMode,
  ConversionOptions,
  ConversionStage,
} from "@/types/conversion";

/**
 * Main thread → convert worker (AGENTS.md §6). The image is the stored,
 * re-encoded original, transferred as an `ArrayBuffer`. `previewBackground`
 * carries the mode because each mode has its own tracing budget, and the
 * preview must show the pixels that would be traced.
 */
export type ConvertRequest =
  | { type: "convert"; id: string; image: ArrayBuffer; options: ConversionOptions }
  | {
      type: "previewBackground";
      id: string;
      image: ArrayBuffer;
      mode: ConversionMode;
      tolerance: number;
    };

/** Convert worker → main thread. `preview` answers `previewBackground`. */
export type ConvertResponse =
  | { type: "status"; id: string; stage: ConversionStage }
  | { type: "done"; id: string; svg: string; width: number; height: number; ms: number }
  | {
      type: "preview";
      id: string;
      /** RGBA pixels, `width × height × 4` bytes; removed background is transparent. */
      pixels: ArrayBuffer;
      width: number;
      height: number;
      /** Share of pixels removed, 0–1. */
      removed: number;
      /** Background colour found on the border (`#rrggbb`), or `null`. */
      color: string | null;
    }
  | { type: "error"; id: string; code: ConversionErrorCode; message: string };
