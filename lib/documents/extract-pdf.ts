import { getDocumentProxy, getResolvedPDFJS } from "unpdf";
import { DocumentError } from "./errors";

export const PDF_MAX_PAGES = 20;
/** Below this many non-space characters a PDF is treated as having no text layer. */
const MIN_TEXT_CHARS = 20;

interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

function isTextItem(x: unknown): x is TextItemLike {
  return typeof x === "object" && x !== null && "str" in x && "transform" in x;
}

/** Rebuild lines and paragraphs from positioned text runs (pdf.js gives runs, not lines). */
function pageItemsToText(items: TextItemLike[]): string {
  let out = "";
  let lastY: number | null = null;
  let lastXEnd = 0;
  let lastHeight = 10;

  let brokeLine = false; // pdf.js already ended the previous line (hasEOL)

  for (const it of items) {
    const x = it.transform[4] ?? 0;
    const y = it.transform[5] ?? 0;
    const h = Math.abs(it.height) || lastHeight;
    if (!it.str && !it.hasEOL) continue;

    if (lastY !== null && it.str && Math.abs(y - lastY) > h * 0.5) {
      // New line; a gap well beyond normal leading marks a paragraph/section boundary.
      const paragraph = Math.abs(y - lastY) > Math.max(h, lastHeight) * 1.8;
      if (!brokeLine) out += "\n";
      if (paragraph && !out.endsWith("\n\n")) out += "\n";
    } else if (lastY !== null && !brokeLine && x - lastXEnd > h * 0.15 && !/\s$/.test(out) && !/^\s/.test(it.str)) {
      out += " ";
    }
    out += it.str;
    brokeLine = Boolean(it.hasEOL);
    if (brokeLine) out += "\n";
    if (it.str) {
      lastY = y;
      lastXEnd = x + it.width;
      if (it.str.trim()) lastHeight = h;
    }
  }
  return out;
}

function classifyPdfError(err: unknown): never {
  const name = (err as { name?: string } | null)?.name ?? "";
  if (name === "PasswordException") {
    throw new DocumentError("PASSWORD_PROTECTED", "This PDF is password-protected. Remove the password or paste the resume text.");
  }
  if (name === "InvalidPDFException" || name === "FormatError" || name === "MissingPDFException") {
    throw new DocumentError("CORRUPTED_DOCUMENT", "The PDF appears to be corrupted and could not be read.");
  }
  throw new DocumentError("EXTRACTION_FAILED", "Could not extract text from the PDF. Try another export or paste the text.");
}

async function hasImages(page: { getOperatorList(): Promise<{ fnArray: number[] }> }): Promise<boolean> {
  const pdfjs = await getResolvedPDFJS();
  const imageOps = new Set<number>([
    pdfjs.OPS.paintImageXObject,
    pdfjs.OPS.paintInlineImageXObject,
    pdfjs.OPS.paintImageMaskXObject,
    pdfjs.OPS.paintImageXObjectRepeat,
  ]);
  const ops = await page.getOperatorList();
  return ops.fnArray.some((op) => imageOps.has(op));
}

/** Extract text from every page of a PDF held in memory. No temp files are written. */
export async function extractPdfText(buf: Buffer): Promise<{ text: string; pages: number }> {
  let pdf;
  try {
    pdf = await getDocumentProxy(new Uint8Array(buf), {
      // This pdf.js build contains no eval/new Function paths (font code is never compiled).
      verbosity: 0, // keep pdf.js from logging document details
      disableFontFace: true,
      stopAtErrors: false,
    });
  } catch (err) {
    classifyPdfError(err);
  }

  try {
    if (pdf.numPages > PDF_MAX_PAGES) {
      throw new DocumentError("TEXT_TOO_LONG", `PDF has ${pdf.numPages} pages; the maximum for a resume is ${PDF_MAX_PAGES}.`);
    }
    const pages: string[] = [];
    let sawImages = false;
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const text = pageItemsToText((content.items as unknown[]).filter(isTextItem)).trim();
      pages.push(text);
      if (!text && !sawImages) sawImages = await hasImages(page);
      page.cleanup();
    }
    const text = pages.filter(Boolean).join("\n\n");
    if (text.replace(/\s/g, "").length < MIN_TEXT_CHARS) {
      if (sawImages) {
        throw new DocumentError(
          "SCANNED_PDF",
          "This PDF looks scanned (images only, no selectable text). Upload a text-based PDF or paste the resume text.",
        );
      }
      throw new DocumentError("EMPTY_DOCUMENT", "The PDF contains no extractable text.");
    }
    return { text, pages: pdf.numPages };
  } catch (err) {
    if (err instanceof DocumentError) throw err;
    classifyPdfError(err);
  } finally {
    await pdf.loadingTask.destroy(); // frees parsed objects; nothing was written to disk
  }
}
