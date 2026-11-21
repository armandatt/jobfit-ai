import { normalizeText } from "@/lib/preprocessing/normalize";
import { LIMITS } from "@/lib/validation/request.schema";
import { detectDocumentKind, type DocumentKind } from "./detect-type";
import { DocumentError } from "./errors";
import { extractDocxText } from "./extract-docx";
import { extractPdfText } from "./extract-pdf";

import { MAX_UPLOAD_BYTES } from "./limits";

export { MAX_UPLOAD_BYTES };

export interface UploadedDocument {
  bytes: Buffer;
  fileName: string;
  mimeType: string;
}

export interface ProcessedDocument {
  kind: DocumentKind;
  /** Normalized extracted text. Anonymization happens inside the analysis engine, before any model call. */
  text: string;
  pages?: number;
}

/**
 * Upload → size check → type detection (magic bytes) → PDF/DOCX extraction →
 * normalization → content validation. Everything stays in memory.
 */
export async function processDocument(doc: UploadedDocument): Promise<ProcessedDocument> {
  if (doc.bytes.length === 0) throw new DocumentError("EMPTY_DOCUMENT", "The uploaded file is empty.");
  if (doc.bytes.length > MAX_UPLOAD_BYTES) {
    throw new DocumentError("FILE_TOO_LARGE", `File exceeds the ${MAX_UPLOAD_BYTES / 1024 / 1024} MB limit.`);
  }

  const kind = detectDocumentKind(doc.bytes, doc.fileName, doc.mimeType);
  let raw: string;
  let pages: number | undefined;
  if (kind === "pdf") {
    ({ text: raw, pages } = await extractPdfText(doc.bytes));
  } else {
    ({ text: raw } = await extractDocxText(doc.bytes));
  }
  const text = normalizeText(raw);

  if (text.length < LIMITS.resumeMin) {
    throw new DocumentError("EMPTY_DOCUMENT", `The document has too little text (under ${LIMITS.resumeMin} characters) to analyze.`);
  }
  if (text.length > LIMITS.resumeMax) {
    throw new DocumentError(
      "TEXT_TOO_LONG",
      `Extracted text is ${text.length} characters; the limit is ${LIMITS.resumeMax}. Upload a shorter resume.`,
    );
  }
  return { kind, text, pages };
}
