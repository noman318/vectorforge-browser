/** Why an upload was rejected. Shown to the user through `message`. */
export const UPLOAD_ERROR_CODES = [
  "empty-file",
  "file-too-large",
  "unsupported-format",
  "svg-not-available",
  "dimensions-too-large",
  "corrupt-image",
  "too-large-for-browser",
  "unsupported-browser",
  "timeout",
  "failed",
] as const;
export type UploadErrorCode = (typeof UPLOAD_ERROR_CODES)[number];

export class UploadError extends Error {
  readonly code: UploadErrorCode;

  constructor(code: UploadErrorCode, message: string) {
    super(message);
    this.name = "UploadError";
    this.code = code;
  }
}
