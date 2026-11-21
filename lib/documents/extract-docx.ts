import mammoth from "mammoth";
import { DocumentError } from "./errors";
import { listZipEntries } from "./zip-inspect";

/** Zip-bomb guards, checked on the central directory before anything is inflated. */
const MAX_UNCOMPRESSED_BYTES = 50 * 1024 * 1024;
const MAX_ENTRIES = 2000;

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&nbsp;": " " };

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&(?:amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m);
}

/**
 * Convert mammoth's semantic HTML to plain text, keeping headings, paragraphs,
 * list bullets and table rows on their own lines. Images are dropped, never rendered.
 */
export function htmlToStructuredText(html: string): string {
  return decodeEntities(
    html
      .replace(/<img[^>]*>/gi, "")
      .replace(/<h[1-6][^>]*>/gi, "\n\n")
      .replace(/<\/h[1-6]>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<\/(p|li|tr|ul|ol|table)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/t[dh]>/gi, " | ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/ \| \n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Extract structured text from a DOCX held in memory. No temp files; macros/embedded objects are never executed. */
export async function extractDocxText(buf: Buffer): Promise<{ text: string }> {
  const entries = listZipEntries(buf);
  if (!entries || !entries.some((e) => e.name === "word/document.xml")) {
    throw new DocumentError("CORRUPTED_DOCUMENT", "The DOCX file is invalid or corrupted.");
  }
  if (entries.some((e) => e.name === "EncryptionInfo" || e.name === "EncryptedPackage")) {
    throw new DocumentError("PASSWORD_PROTECTED", "This DOCX is password-protected. Remove the password or paste the resume text.");
  }
  const total = entries.reduce((s, e) => s + e.uncompressedSize, 0);
  if (entries.length > MAX_ENTRIES || total > MAX_UNCOMPRESSED_BYTES) {
    throw new DocumentError("CORRUPTED_DOCUMENT", "The DOCX file is too large when decompressed.");
  }

  let html: string;
  try {
    const res = await mammoth.convertToHtml(
      { buffer: buf },
      // Drop images entirely instead of inlining them as base64.
      { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) },
    );
    html = res.value;
  } catch {
    throw new DocumentError("CORRUPTED_DOCUMENT", "The DOCX file is invalid or corrupted.");
  }

  const text = htmlToStructuredText(html);
  if (!text.replace(/\s/g, "")) throw new DocumentError("EMPTY_DOCUMENT", "The DOCX document contains no text.");
  return { text };
}
