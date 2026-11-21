import { NextResponse } from "next/server";
import { AnalysisError, analyzeResume } from "@/lib/ai/analyze-resume";
import { createGeminiClient } from "@/lib/ai/gemini";
import { ModelError } from "@/lib/ai/model-client";
import { BodyTooLargeError, fail, readBodyCapped } from "@/lib/api/http";
import { parseUpload, UploadShapeError } from "@/lib/api/parse-upload";
import { DocumentError } from "@/lib/documents/errors";
import { MAX_UPLOAD_BYTES, processDocument } from "@/lib/documents/process-document";
import { AnalyzeRequestSchema, LIMITS } from "@/lib/validation/request.schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
/** Gemini calls take ~15–60 s (plus one possible corrective retry); allow up to 5 min on Vercel. */
export const maxDuration = 300;

/** Multipart cap: the 5 MB file plus room for the JD text and form boundaries. */
const MULTIPART_MAX_BYTES = MAX_UPLOAD_BYTES + LIMITS.bodyMaxBytes;

/**
 * POST /api/analyze
 * - application/json: { resumeText, jobDescription, promptVersion? }   (Milestone 1 contract, unchanged)
 * - multipart/form-data: resume (PDF/DOCX file), jobDescription, promptVersion?
 * Both paths converge on the same validated request → analyzeResume().
 */
export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";
  const isMultipart = contentType.toLowerCase().startsWith("multipart/form-data");

  try {
    let input: unknown;
    if (isMultipart) {
      const body = await readBodyCapped(request, MULTIPART_MAX_BYTES);
      const upload = await parseUpload(body, contentType);
      // Validate the JD before spending effort on extraction.
      const jdCheck = AnalyzeRequestSchema.pick({ jobDescription: true, promptVersion: true }).safeParse({
        jobDescription: upload.jobDescription,
        promptVersion: upload.promptVersion,
      });
      if (!jdCheck.success) return fail("INVALID_INPUT", "Invalid request.", jdCheck.error.issues.map((i) => i.message));
      const doc = await processDocument(upload.resume);
      input = { resumeText: doc.text, jobDescription: jdCheck.data.jobDescription, promptVersion: jdCheck.data.promptVersion };
    } else {
      const body = await readBodyCapped(request, LIMITS.bodyMaxBytes);
      try {
        input = JSON.parse(body.toString("utf8"));
      } catch {
        return fail("INVALID_INPUT", "Request body must be valid JSON (or multipart/form-data with a resume file).");
      }
    }

    // Validate before touching the model client so bad input is always a 400.
    const parsed = AnalyzeRequestSchema.safeParse(input);
    if (!parsed.success) {
      return fail("INVALID_INPUT", "Invalid request.", parsed.error.issues.map((i) => i.message));
    }

    const { data, metadata } = await analyzeResume(parsed.data, createGeminiClient());
    return NextResponse.json({ success: true, data, metadata: { ...metadata, inputType: isMultipart ? "file" : "text" } });
  } catch (err) {
    // Only codes are logged — never document text, resume/JD content or model output.
    if (err instanceof BodyTooLargeError) {
      return fail(isMultipart ? "FILE_TOO_LARGE" : "PAYLOAD_TOO_LARGE", "Request body is too large.");
    }
    if (err instanceof UploadShapeError) return fail("INVALID_INPUT", err.message);
    if (err instanceof DocumentError) {
      console.warn(`[analyze] ${err.code}`);
      return fail(err.code, err.message);
    }
    if (err instanceof AnalysisError) {
      console.error(`[analyze] ${err.code}`);
      // Model-output issues may quote resume content, so details are only returned for input errors.
      return fail(err.code, err.message, err.code === "INVALID_INPUT" ? err.details : undefined);
    }
    if (err instanceof ModelError && err.kind === "config") {
      console.error("[analyze] CONFIG_ERROR");
      return fail("CONFIG_ERROR", "Analysis service is not configured.");
    }
    console.error("[analyze] UNEXPECTED_ERROR");
    return fail("MODEL_ERROR", "Analysis failed unexpectedly.");
  }
}
