import { describe, expect, it } from "vitest";
import { AnalysisError, analyzeResume } from "@/lib/ai/analyze-resume";
import { goodAnalysis, jds, mockClient, resumes } from "./helpers";

const input = { resumeText: resumes.strong_fullstack, jobDescription: jds.fullstack_required_preferred };

describe("analyzeResume (mocked Gemini)", () => {
  it("returns the 5-key contract for a strong full-stack match", async () => {
    const client = mockClient([JSON.stringify(goodAnalysis())]);
    const { data, metadata } = await analyzeResume(input, client);
    expect(Object.keys(data).sort()).toEqual(["match_score", "matched_skills", "missing_skills", "reasons", "rewritten_bullets"]);
    expect(data.match_score).toBe(89);
    expect(data.reasons.technical_skill_alignment).toMatchObject({ score: 36, maximum: 40 });
    expect(metadata).toMatchObject({ promptVersion: "v2", attempts: 1, missingPreferred: ["AWS"], missingRequired: [] });
  });

  it("sends only anonymized text to the model", async () => {
    const client = mockClient([JSON.stringify(goodAnalysis())]);
    await analyzeResume(input, client);
    const sent = client.calls[0]!.user;
    expect(sent).not.toMatch(/Aarav|aarav\.test@example\.com|98765 43210|hr@example\.com/);
    expect(sent).toContain("[EMAIL]");
  });

  it("rejects empty / invalid input without calling the model", async () => {
    const client = mockClient([]);
    await expect(analyzeResume({ resumeText: "", jobDescription: 5 }, client)).rejects.toMatchObject({ code: "INVALID_INPUT" });
    await expect(analyzeResume({ ...input, promptVersion: "v9" }, client)).rejects.toBeInstanceOf(AnalysisError);
    expect(client.calls).toHaveLength(0);
  });

  it("retries once with a correction after invalid JSON, then succeeds", async () => {
    const client = mockClient(["{not json", JSON.stringify(goodAnalysis())]);
    const { metadata } = await analyzeResume(input, client);
    expect(metadata.attempts).toBe(2);
    expect(client.calls[1]!.user).toMatch(/rejected by automated validation/);
  });

  it("fails after two invalid responses (no silent fixes)", async () => {
    const bad = goodAnalysis();
    bad.criteria.technical_skill_alignment.score = 55; // above max 40
    const client = mockClient([JSON.stringify(bad), JSON.stringify(bad)]);
    await expect(analyzeResume(input, client)).rejects.toMatchObject({ code: "INVALID_MODEL_OUTPUT" });
    expect(client.calls).toHaveLength(2);
  });

  it("retries when a bullet introduces unsupported metrics", async () => {
    const fabricated = goodAnalysis();
    fabricated.rewritten_bullets[0]!.rewritten = "Developed a book marketplace used by 2,000 students.";
    const client = mockClient([JSON.stringify(fabricated), JSON.stringify(goodAnalysis())]);
    const { metadata } = await analyzeResume(input, client);
    expect(metadata.attempts).toBe(2);
    expect(client.calls[1]!.user).toMatch(/introduces numbers/);
  });

  it("overrides an inconsistent model total with the criteria sum", async () => {
    const off = { ...goodAnalysis(), match_score: 97 };
    const { data, metadata } = await analyzeResume(input, mockClient([JSON.stringify(off)]));
    expect(data.match_score).toBe(89);
    expect(metadata.warnings.join(" ")).toMatch(/replaced by backend criteria sum/);
  });
});
