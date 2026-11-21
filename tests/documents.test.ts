import { describe, expect, it } from "vitest";
import { MIME } from "@/lib/documents/detect-type";
import { processDocument } from "@/lib/documents/process-document";
import { extractPdfText } from "@/lib/documents/extract-pdf";
import { anonymize } from "@/lib/preprocessing/anonymize";
import { makeDocx, makePdf } from "./fixtures/make-docs";
import { resumes } from "./helpers";

const RESUME_LINES = resumes.strong_fullstack.split("\n");
const pdfDoc = (bytes: Buffer, fileName = "resume.pdf", mimeType = MIME.pdf) => ({ bytes, fileName, mimeType });
const docxDoc = (bytes: Buffer, fileName = "resume.docx", mimeType = MIME.docx) => ({ bytes, fileName, mimeType });

describe("PDF extraction", () => {
  it("extracts text with line and paragraph boundaries", async () => {
    const { text, kind } = await processDocument(pdfDoc(makePdf([RESUME_LINES])));
    expect(kind).toBe("pdf");
    expect(text).toContain("Built REST APIs in Node.js and Express.js for an internal inventory dashboard");
    expect(text).toMatch(/EDUCATION\nB\.Tech in Computer Science/);
    expect(text).toMatch(/\n\nSKILLS\n/); // blank-line gap preserved as a section break
  });

  it("extracts every page of a multi-page PDF", async () => {
    const { text, pages } = await extractPdfText(makePdf([["Page one: React projects"], ["Page two: Docker and Kubernetes"], ["Page three: B.Tech CSE"]]));
    expect(pages).toBe(3);
    expect(text).toMatch(/Page one[\s\S]*Page two[\s\S]*Page three/);
  });

  it("rejects an empty PDF", async () => {
    await expect(processDocument(pdfDoc(makePdf([[""]])))).rejects.toMatchObject({ code: "EMPTY_DOCUMENT" });
  });

  it("detects a scanned / image-only PDF", async () => {
    await expect(processDocument(pdfDoc(makePdf([[]], { imageOnly: true })))).rejects.toMatchObject({ code: "SCANNED_PDF" });
  });

  it("rejects a corrupted PDF", async () => {
    const bad = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog garbage");
    await expect(processDocument(pdfDoc(bad))).rejects.toMatchObject({ code: expect.stringMatching(/CORRUPTED_DOCUMENT|EXTRACTION_FAILED/) });
  });

  it("rejects a password-protected PDF", async () => {
    await expect(processDocument(pdfDoc(makePdf([RESUME_LINES], { encrypted: true })))).rejects.toMatchObject({ code: "PASSWORD_PROTECTED" });
  });
});

describe("DOCX extraction", () => {
  it("extracts paragraphs and keeps bullets", async () => {
    const { text, kind } = await processDocument(docxDoc(await makeDocx(RESUME_LINES)));
    expect(kind).toBe("docx");
    expect(text).toContain("- Built REST APIs in Node.js and Express.js");
    expect(text).toMatch(/\nEXPERIENCE\n/);
  });

  it("rejects a corrupted DOCX", async () => {
    const zip = await makeDocx(RESUME_LINES);
    const broken = Buffer.concat([zip.subarray(0, 200), Buffer.alloc(100), zip.subarray(300)]);
    await expect(processDocument(docxDoc(broken))).rejects.toMatchObject({ code: "CORRUPTED_DOCUMENT" });
  });
});

describe("file validation", () => {
  it("rejects unsupported formats", async () => {
    await expect(processDocument({ bytes: Buffer.from("plain text resume ".repeat(10)), fileName: "resume.txt", mimeType: "text/plain" })).rejects.toMatchObject({
      code: "UNSUPPORTED_FILE_TYPE",
    });
  });

  it("rejects files over 5 MB", async () => {
    await expect(processDocument(pdfDoc(Buffer.alloc(5 * 1024 * 1024 + 1)))).rejects.toMatchObject({ code: "FILE_TOO_LARGE" });
  });

  it("rejects MIME / extension spoofing", async () => {
    const pdf = makePdf([RESUME_LINES]);
    await expect(processDocument(pdfDoc(pdf, "resume.pdf", "image/png"))).rejects.toMatchObject({ code: "FILE_TYPE_MISMATCH" });
    await expect(processDocument(pdfDoc(pdf, "resume.docx", MIME.docx))).rejects.toMatchObject({ code: "FILE_TYPE_MISMATCH" });
    // A non-PDF renamed to .pdf
    await expect(processDocument(pdfDoc(Buffer.from("MZ executable bytes ".repeat(5))))).rejects.toMatchObject({ code: "CORRUPTED_DOCUMENT" });
  });
});

describe("anonymization keeps technical content", () => {
  it("redacts identifiers but preserves skills, companies and tech-like first lines", () => {
    const src =
      "AARAV TESTNAME\nMobile: +91-98765-43210 | Email: aarav.t@example.com\nLinkedIn: aarav-testname\n" +
      "Skills: Java, C++, C#, Go, Rust, Swift, R, SQL, Spring Boot, Node.js\nIntern at Infosys, built Aarav's Book Exchange project (2023 - 2024)";
    const { text } = anonymize(src);
    expect(text).not.toMatch(/AARAV|Aarav|TESTNAME|98765|aarav\.t@|aarav-testname/);
    for (const kept of ["Java, C++, C#, Go, Rust, Swift, R, SQL, Spring Boot, Node.js", "Infosys", "Book Exchange", "2023 - 2024"]) {
      expect(text).toContain(kept);
    }
    expect(anonymize("Spring Boot\nMicroservices developer").redactions.name).toBeUndefined();
  });

  it("does not redact company names in a JD", () => {
    const { text } = anonymize("Acme Cloud Systems\nHiring a backend intern. Call 98765 43210.", { detectName: false });
    expect(text).toContain("Acme Cloud Systems");
    expect(text).toContain("[PHONE]");
  });
});
