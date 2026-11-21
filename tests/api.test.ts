import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MIME } from "@/lib/documents/detect-type";
import { makeDocx, makePdf } from "./fixtures/make-docs";
import { goodAnalysis, jds, mockClient, resumes } from "./helpers";

// Replace the real Gemini client: no network, no API key.
const state = vi.hoisted(() => ({ client: null as unknown as ReturnType<typeof import("./helpers").mockClient> }));
vi.mock("@/lib/ai/gemini", () => ({ createGeminiClient: () => state.client }));

const { POST } = await import("@/app/api/analyze/route");

const URL_ = "http://localhost/api/analyze";
const RESUME_LINES = resumes.strong_fullstack.split("\n");

function multipart(file: Buffer, name: string, type: string, jd: string = jds.fullstack_required_preferred) {
  const form = new FormData();
  form.append("resume", new File([new Uint8Array(file)], name, { type }));
  form.append("jobDescription", jd);
  form.append("promptVersion", "v2");
  return new Request(URL_, { method: "POST", body: form });
}

let logs: string[] = [];
beforeEach(() => {
  state.client = mockClient([JSON.stringify(goodAnalysis())]);
  logs = [];
  for (const m of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, m).mockImplementation((...a: unknown[]) => void logs.push(a.map(String).join(" ")));
  }
});
afterEach(() => vi.restoreAllMocks());

describe("POST /api/analyze", () => {
  it("keeps the Milestone 1 JSON text contract", async () => {
    const res = await POST(
      new Request(URL_, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resumeText: resumes.strong_fullstack, jobDescription: jds.fullstack_required_preferred, promptVersion: "v2" }),
      }),
    );
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(Object.keys(body.data).sort()).toEqual(["match_score", "matched_skills", "missing_skills", "reasons", "rewritten_bullets"]);
    expect(body.metadata).toMatchObject({ promptVersion: "v2", inputType: "text" });
  });

  it.each([
    ["PDF", () => makePdf([RESUME_LINES]), "resume.pdf", MIME.pdf],
    ["DOCX", () => makeDocx(RESUME_LINES), "resume.docx", MIME.docx],
  ])("analyzes an uploaded %s through the same engine with anonymized text only", async (_k, make, name, type) => {
    const res = await POST(multipart(await make(), name, type));
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data.match_score).toBe(89);
    expect(body.metadata.inputType).toBe("file");

    const sent = state.client.calls[0]!.user;
    expect(sent).toContain("Built REST APIs in Node.js and Express.js");
    expect(sent).not.toMatch(/Aarav|Testname|aarav\.test@example\.com|98765|hr@example\.com/);
    // Nothing from the document is logged or echoed back.
    expect(logs.join("\n")).not.toMatch(/Aarav|REST APIs|example\.com/);
    expect(JSON.stringify(body)).not.toMatch(/Aarav|aarav\.test/);
  });

  it("returns proper status codes for bad uploads without calling the model", async () => {
    const cases: [Request, number, string][] = [
      [multipart(Buffer.from("hello ".repeat(20)), "resume.txt", "text/plain"), 415, "UNSUPPORTED_FILE_TYPE"],
      [multipart(makePdf([RESUME_LINES]), "resume.pdf", "image/png"), 415, "FILE_TYPE_MISMATCH"],
      [multipart(makePdf([[]], { imageOnly: true }), "scan.pdf", MIME.pdf), 422, "SCANNED_PDF"],
      [multipart(makePdf([RESUME_LINES]), "resume.pdf", MIME.pdf, "too short"), 400, "INVALID_INPUT"],
      [multipart(Buffer.alloc(5 * 1024 * 1024 + 10), "big.pdf", MIME.pdf), 413, "FILE_TOO_LARGE"],
    ];
    for (const [req, status, code] of cases) {
      const res = await POST(req);
      expect(res.status, code).toBe(status);
      expect((await res.json()).error.code).toBe(code);
    }
    expect(state.client.calls).toHaveLength(0);
  });
});
