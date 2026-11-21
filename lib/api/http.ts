import { NextResponse } from "next/server";
import type { AnalyzeErrorCode } from "@/types/analysis";

export const STATUS: Record<AnalyzeErrorCode, number> = {
  INVALID_INPUT: 400,
  PAYLOAD_TOO_LARGE: 413,
  FILE_TOO_LARGE: 413,
  UNSUPPORTED_FILE_TYPE: 415,
  FILE_TYPE_MISMATCH: 415,
  EMPTY_DOCUMENT: 422,
  SCANNED_PDF: 422,
  PASSWORD_PROTECTED: 422,
  CORRUPTED_DOCUMENT: 422,
  EXTRACTION_FAILED: 422,
  TEXT_TOO_LONG: 422,
  CONFIG_ERROR: 500,
  MODEL_ERROR: 502,
  INVALID_MODEL_OUTPUT: 502,
  MODEL_TIMEOUT: 504,
};

export function fail(code: AnalyzeErrorCode, message: string, details?: string[]) {
  return NextResponse.json(
    { success: false, error: { code, message, ...(details ? { details } : {}) } },
    { status: STATUS[code] },
  );
}

export class BodyTooLargeError extends Error {}

/**
 * Read the request body into memory, aborting as soon as it exceeds `maxBytes`
 * (does not trust Content-Length, which can be absent or wrong).
 */
export async function readBodyCapped(request: Request, maxBytes: number): Promise<Buffer> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new BodyTooLargeError();
  if (!request.body) return Buffer.alloc(0);

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new BodyTooLargeError();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
