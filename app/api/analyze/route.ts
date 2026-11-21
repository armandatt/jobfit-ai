import { NextResponse } from "next/server";
import { AnalysisError, analyzeResume } from "@/lib/ai/analyze-resume";
import { createGeminiClient } from "@/lib/ai/gemini";
import { ModelError } from "@/lib/ai/model-client";
import { AnalyzeRequestSchema, LIMITS } from "@/lib/validation/request.schema";
import type { AnalyzeErrorCode } from "@/types/analysis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const STATUS: Record<AnalyzeErrorCode, number> = {
  INVALID_INPUT: 400,
  PAYLOAD_TOO_LARGE: 413,
  CONFIG_ERROR: 500,
  MODEL_TIMEOUT: 504,
  MODEL_ERROR: 502,
  INVALID_MODEL_OUTPUT: 502,
};

function fail(code: AnalyzeErrorCode, message: string, details?: string[]) {
  return NextResponse.json({ success: false, error: { code, message, ...(details ? { details } : {}) } }, { status: STATUS[code] });
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > LIMITS.bodyMaxBytes) {
    return fail("PAYLOAD_TOO_LARGE", `Request body exceeds ${LIMITS.bodyMaxBytes} bytes.`);
  }
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail("INVALID_INPUT", "Request body must be valid JSON.");
  }

  // Validate before touching the model client so bad input is always a 400.
  const parsed = AnalyzeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return fail("INVALID_INPUT", "Invalid request.", parsed.error.issues.map((i) => i.message));
  }

  try {
    const { data, metadata } = await analyzeResume(parsed.data, createGeminiClient());
    return NextResponse.json({ success: true, data, metadata });
  } catch (err) {
    if (err instanceof AnalysisError) {
      // Log only the code — never resume/JD content or model output.
      console.error(`[analyze] ${err.code}`);
      // Validation details for bad input are safe (they describe the request shape);
      // model-output issues may quote resume content, so they are not returned.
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
