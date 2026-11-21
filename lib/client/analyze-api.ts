/**
 * Browser client for the real POST /api/analyze endpoint (Milestones 1 & 2).
 * Uses XMLHttpRequest only to get genuine upload-progress events for files.
 */
import { z } from "zod";
import { PROMPT_VERSIONS, type PromptVersion } from "@/lib/prompts/prompt-types";
import { AnalysisResultSchema } from "@/lib/validation/analysis.schema";

export const AnalysisResponseSchema = z.object({
  success: z.literal(true),
  data: AnalysisResultSchema,
  metadata: z.looseObject({
    model: z.string(),
    promptVersion: z.enum(PROMPT_VERSIONS),
    rubricVersion: z.string().optional(),
    inputType: z.enum(["text", "file"]).optional(),
    missingRequired: z.array(z.string()).default([]),
    missingPreferred: z.array(z.string()).default([]),
    warnings: z.array(z.string()).default([]),
    redactions: z.record(z.string(), z.number()).default({}),
  }),
});

export type AnalysisResponse = z.infer<typeof AnalysisResponseSchema>;

export type AnalyzeInput =
  | { kind: "file"; file: File; jobDescription: string; promptVersion: PromptVersion }
  | { kind: "text"; resumeText: string; jobDescription: string; promptVersion: PromptVersion };

export class AnalyzeRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
    this.name = "AnalyzeRequestError";
  }
}

/** Plain-language messages for backend error codes (lib/api/http.ts). */
const FRIENDLY: Record<string, string> = {
  INVALID_INPUT: "Some input is invalid. Check the resume and job description and try again.",
  PAYLOAD_TOO_LARGE: "The request is too large. Shorten the text and try again.",
  FILE_TOO_LARGE: "That file is larger than 5 MB. Upload a smaller file or paste the text.",
  UNSUPPORTED_FILE_TYPE: "Only PDF and DOCX resumes are supported.",
  FILE_TYPE_MISMATCH: "The file's contents don't match its type. Re-export it as PDF or DOCX.",
  EMPTY_DOCUMENT: "We couldn't find enough text in that document.",
  SCANNED_PDF: "This PDF looks scanned, so it has no selectable text. Upload a text-based PDF or paste your resume text.",
  PASSWORD_PROTECTED: "This file is password-protected. Remove the password or paste your resume text.",
  CORRUPTED_DOCUMENT: "This file appears to be damaged and couldn't be read.",
  EXTRACTION_FAILED: "We couldn't read text from this file. Try another export or paste the text.",
  TEXT_TOO_LONG: "The resume is too long to analyze. Trim it to the most relevant content.",
  CONFIG_ERROR: "The analysis service isn't configured yet. Please contact the project team.",
  MODEL_TIMEOUT: "The analysis took too long. Please try again.",
  MODEL_ERROR: "The AI service is unavailable right now. Please try again shortly.",
  INVALID_MODEL_OUTPUT: "The AI returned a result that failed our accuracy checks. Please try again.",
};

export function friendlyMessage(code: string, serverMessage?: string): string {
  // Document errors carry specific, user-safe server messages; prefer those.
  const docCodes = ["EMPTY_DOCUMENT", "TEXT_TOO_LONG", "FILE_TYPE_MISMATCH", "INVALID_INPUT"];
  if (serverMessage && docCodes.includes(code)) return serverMessage;
  return FRIENDLY[code] ?? "Something went wrong. Please try again.";
}

function buildBody(input: AnalyzeInput): { body: FormData | string; contentType?: string } {
  if (input.kind === "file") {
    const form = new FormData();
    form.append("resume", input.file, input.file.name);
    form.append("jobDescription", input.jobDescription);
    form.append("promptVersion", input.promptVersion);
    return { body: form }; // browser sets the multipart boundary
  }
  return {
    body: JSON.stringify({ resumeText: input.resumeText, jobDescription: input.jobDescription, promptVersion: input.promptVersion }),
    contentType: "application/json",
  };
}

export function parseAnalyzeResponse(status: number, text: string): AnalysisResponse {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AnalyzeRequestError("The server returned an unexpected response. Please try again.", "MALFORMED_RESPONSE", status);
  }
  if (status < 200 || status >= 300 || (json as { success?: boolean })?.success !== true) {
    const err = (json as { error?: { code?: string; message?: string; details?: string[] } })?.error;
    const code = err?.code ?? "UNKNOWN";
    const detail = code === "INVALID_INPUT" && err?.details?.length ? err.details.join(" ") : err?.message;
    throw new AnalyzeRequestError(friendlyMessage(code, detail), code, status);
  }
  const parsed = AnalysisResponseSchema.safeParse(json);
  if (!parsed.success) {
    throw new AnalyzeRequestError("The analysis result was incomplete or malformed. Please try again.", "MALFORMED_RESPONSE", status);
  }
  return parsed.data;
}

export function submitAnalysis(
  input: AnalyzeInput,
  opts: { onUploadProgress?: (fraction: number) => void; signal?: AbortSignal } = {},
): Promise<AnalysisResponse> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/analyze");
    const { body, contentType } = buildBody(input);
    if (contentType) xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onUploadProgress?.(e.loaded / e.total);
    };
    xhr.upload.onload = () => opts.onUploadProgress?.(1);
    xhr.onload = () => {
      try {
        resolve(parseAnalyzeResponse(xhr.status, xhr.responseText));
      } catch (e) {
        reject(e);
      }
    };
    xhr.onerror = () => reject(new AnalyzeRequestError("Network error. Check your connection and try again.", "NETWORK_ERROR", 0));
    xhr.onabort = () => reject(new AnalyzeRequestError("Analysis cancelled.", "ABORTED", 0));
    opts.signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(body);
  });
}
