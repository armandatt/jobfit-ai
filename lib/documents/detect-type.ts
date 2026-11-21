import { DocumentError } from "./errors";
import { listZipEntries } from "./zip-inspect";

export type DocumentKind = "pdf" | "docx";

export const MIME: Record<DocumentKind, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/** Browsers/clients sometimes send these for any file; they don't count as a claim. */
const GENERIC_MIME = new Set(["", "application/octet-stream", "binary/octet-stream", "application/zip", "application/x-zip-compressed"]);

/** Detect from magic bytes / internal structure only (never from name or declared MIME). */
export function sniffKind(buf: Buffer): DocumentKind | null {
  // PDF header may be preceded by junk within the first 1 KB (spec-tolerated).
  if (buf.subarray(0, 1024).includes("%PDF-")) return "pdf";
  if (buf.length > 4 && buf.readUInt32LE(0) === 0x04034b50) {
    const entries = listZipEntries(buf);
    if (entries?.some((e) => e.name === "word/document.xml")) return "docx";
  }
  return null;
}

function extensionOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i + 1).toLowerCase();
}

/**
 * Resolve the document kind and reject spoofing: actual bytes, file extension and
 * declared MIME type must all agree (generic MIME types are tolerated).
 */
export function detectDocumentKind(buf: Buffer, fileName: string, declaredMime: string): DocumentKind {
  const kind = sniffKind(buf);
  const ext = extensionOf(fileName);
  if (!kind) {
    if (ext === "doc") throw new DocumentError("UNSUPPORTED_FILE_TYPE", "Legacy .doc files are not supported. Save as .docx or PDF.");
    if (ext === "pdf" || ext === "docx") {
      throw new DocumentError("CORRUPTED_DOCUMENT", `The file is not a valid ${ext.toUpperCase()} document.`);
    }
    throw new DocumentError("UNSUPPORTED_FILE_TYPE", "Unsupported file type. Upload a PDF or DOCX resume.");
  }
  if (ext !== kind) {
    throw new DocumentError("FILE_TYPE_MISMATCH", `File extension ".${ext || "none"}" does not match its content (${kind.toUpperCase()}).`);
  }
  const mime = declaredMime.split(";")[0]!.trim().toLowerCase();
  if (!GENERIC_MIME.has(mime) && mime !== MIME[kind]) {
    throw new DocumentError("FILE_TYPE_MISMATCH", `Declared type "${mime}" does not match the file content (${kind.toUpperCase()}).`);
  }
  return kind;
}
