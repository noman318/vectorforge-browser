import type { UploadErrorCode } from "@/lib/processing/upload-error";
import type { SourceFormat, StoredImageType } from "@/types/conversion";

/** Main thread → import worker. */
export type ImportRequest = { type: "import"; id: string; file: Blob };

/** Import worker → main thread. */
export type ImportResponse =
  | {
      type: "done";
      id: string;
      format: SourceFormat;
      width: number;
      height: number;
      blob: Blob;
      mimeType: StoredImageType;
      originalBytes: number;
    }
  | { type: "error"; id: string; code: UploadErrorCode; message: string };
