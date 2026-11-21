/** Clean up resume/JD text extracted from PDFs/DOCX without changing meaning. */
export function normalizeText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200B-\u200D\uFEFF]/g, "") // zero-width chars
    .replace(/\u00A0/g, " ") // non-breaking space
    .replace(/[\u2022\u25CF\u25AA\u25A0\u25E6\u2023\u2043\u2219\u00B7\u27A2\u27A4\u25B8\u25BA\u2713\u2714\uF0B7\uF0A7\uF076\uF0D8\uF0FC]\s*/g, "- ") // unify bullet glyphs incl. PDF Symbol/Wingdings private-use bullets
    .replace(/\t/g, " ")
    .replace(/[ ]{2,}/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Lowercased, punctuation-light form used for fuzzy comparisons. Keeps + # . for C++, C#, Node.js. */
export function canonical(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9+#.%\s]/g, " ")
    .replace(/\.(?=\s|$)/g, " ") // sentence-final dots
    .replace(/\s+/g, " ")
    .trim();
}
