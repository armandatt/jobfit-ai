export type DocumentErrorCode =
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_FILE_TYPE"
  | "FILE_TYPE_MISMATCH"
  | "EMPTY_DOCUMENT"
  | "SCANNED_PDF"
  | "PASSWORD_PROTECTED"
  | "CORRUPTED_DOCUMENT"
  | "EXTRACTION_FAILED"
  | "TEXT_TOO_LONG";

/** User-safe error: messages never include document content or library internals. */
export class DocumentError extends Error {
  constructor(
    readonly code: DocumentErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "DocumentError";
  }
}
