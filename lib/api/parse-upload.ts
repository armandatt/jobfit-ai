import { DocumentError } from "@/lib/documents/errors";
import { MAX_UPLOAD_BYTES, type UploadedDocument } from "@/lib/documents/process-document";

export interface UploadFields {
  resume: UploadedDocument;
  jobDescription: unknown;
  promptVersion: unknown;
}

const ALLOWED_FIELDS = new Set(["resume", "jobDescription", "promptVersion"]);

export class UploadShapeError extends Error {}

/** Parse multipart/form-data already read (size-capped) into memory. */
export async function parseUpload(body: Buffer, contentType: string): Promise<UploadFields> {
  let form: FormData;
  try {
    form = await new Response(new Uint8Array(body), { headers: { "content-type": contentType } }).formData();
  } catch {
    throw new UploadShapeError("Malformed multipart/form-data body.");
  }

  const unknown = [...new Set(form.keys())].filter((k) => !ALLOWED_FIELDS.has(k));
  if (unknown.length) throw new UploadShapeError(`Unexpected form fields: ${unknown.join(", ")}.`);
  if (form.getAll("resume").length !== 1) throw new UploadShapeError("Exactly one 'resume' file is required.");

  const file = form.get("resume");
  if (!(file instanceof File)) throw new UploadShapeError("'resume' must be a file (PDF or DOCX).");
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new DocumentError("FILE_TOO_LARGE", `File exceeds the ${MAX_UPLOAD_BYTES / 1024 / 1024} MB limit.`);
  }

  const jd = form.get("jobDescription");
  const pv = form.get("promptVersion");
  return {
    resume: { bytes: Buffer.from(await file.arrayBuffer()), fileName: file.name, mimeType: file.type },
    // Non-string values are passed through so the shared Zod schema rejects them.
    jobDescription: typeof jd === "string" ? jd : jd === null ? undefined : 0,
    promptVersion: typeof pv === "string" ? pv : undefined,
  };
}
