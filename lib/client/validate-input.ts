import { ACCEPTED_EXTENSIONS, MAX_UPLOAD_BYTES } from "@/lib/documents/limits";
import { LIMITS } from "@/lib/validation/request.schema";

/** Client-side pre-checks mirroring the server. The server still validates everything. */
export function validateResumeFile(file: File): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  if (!(ACCEPTED_EXTENSIONS as readonly string[]).includes(ext)) {
    return ext === "doc" ? "Legacy .doc files aren't supported. Save as .docx or PDF." : "Upload a PDF or DOCX file.";
  }
  if (file.size === 0) return "This file is empty.";
  if (file.size > MAX_UPLOAD_BYTES) return `File is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.`;
  return null;
}

export function validateResumeText(text: string): string | null {
  const n = text.trim().length;
  if (n === 0) return "Paste your resume text.";
  if (n < LIMITS.resumeMin) return `Resume text is too short (minimum ${LIMITS.resumeMin} characters).`;
  if (n > LIMITS.resumeMax) return `Resume text is too long (maximum ${LIMITS.resumeMax.toLocaleString()} characters).`;
  return null;
}

export function validateJobDescription(text: string): string | null {
  const n = text.trim().length;
  if (n === 0) return "Paste the job description.";
  if (n < LIMITS.jdMin) return `Job description is too short (minimum ${LIMITS.jdMin} characters).`;
  if (n > LIMITS.jdMax) return `Job description is too long (maximum ${LIMITS.jdMax.toLocaleString()} characters).`;
  return null;
}
