/** Clean up resume/JD text extracted from PDFs/DOCX without changing meaning. */
export function normalizeText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/\r\n?/g, "\n")
    .replace(/[​-‍﻿]/g, "") // zero-width chars
    .replace(/ /g, " ")
    .replace(/[•●▪■◦‣⁃∙·]\s*/g, "- ") // unify bullet glyphs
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
