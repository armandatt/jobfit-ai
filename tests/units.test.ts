import { describe, expect, it } from "vitest";
import { anonymize } from "@/lib/preprocessing/anonymize";
import { normalizeText } from "@/lib/preprocessing/normalize";
import { RUBRIC_TOTAL } from "@/lib/scoring/rubric";
import { computeMatchScore, validateCriteria } from "@/lib/scoring/validate-score";
import { checkGrounding } from "@/lib/validation/grounding";
import { modelResponseJsonSchema } from "@/lib/validation/analysis.schema";
import { PROMPTS } from "@/lib/prompts";
import { goodAnalysis, resumes } from "./helpers";

describe("anonymize", () => {
  it("redacts name, email, phone, profile URL but keeps technical content and years", () => {
    const { text, redactions } = anonymize(normalizeText(resumes.strong_fullstack));
    expect(text).not.toMatch(/Aarav|Testname|aarav\.test@example\.com|98765|linkedin\.com\/in/);
    expect(text).toContain("[NAME]");
    expect(text).toContain("[EMAIL]");
    expect(text).toContain("[PHONE]");
    expect(text).toContain("2022 - 2026");
    expect(text).toContain("Node.js and Express.js");
    expect(redactions).toMatchObject({ name: expect.any(Number), email: 1, phone: 1, profile_url: 1 });
  });

  it("does not treat a heading as a name", () => {
    const { redactions } = anonymize("Full Stack Developer\nSkills: React");
    expect(redactions.name).toBeUndefined();
  });

  it("redacts labelled personal details", () => {
    const { text } = anonymize("Date of Birth: 01/01/2004\nAddress: 12 Example Road, Delhi\nSkills: SQL");
    expect(text).not.toMatch(/2004|Example Road/);
    expect(text).toContain("Skills: SQL");
  });
});

describe("normalize", () => {
  it("cleans unusual whitespace and bullet glyphs", () => {
    const out = normalizeText(resumes.messy_whitespace);
    expect(out).not.toMatch(/\r|\t| {2,}|\n{3,}|[•●]/);
    expect(out).toContain("- built a blog site with React and Node.js");
  });
});

describe("scoring", () => {
  it("rubric sums to 100", () => expect(RUBRIC_TOTAL).toBe(100));

  it("flags scores above rubric maximum and missing criteria", () => {
    const c = goodAnalysis().criteria;
    const issues = validateCriteria({ ...c, technical_skill_alignment: { score: 45, reason: "x" }, additional_strengths: undefined });
    expect(issues.join(" ")).toMatch(/outside 0\.\.40/);
    expect(issues.join(" ")).toMatch(/additional_strengths" is missing/);
  });

  it("computes match score from criteria", () => {
    expect(computeMatchScore(goodAnalysis().criteria)).toBe(89);
  });
});

describe("grounding", () => {
  const resume = anonymize(normalizeText(resumes.strong_fullstack)).text;

  it("passes a grounded analysis", () => {
    expect(checkGrounding(goodAnalysis(), resume)).toEqual([]);
  });

  it("flags invented metrics, technologies and inflated verbs", () => {
    const a = goodAnalysis();
    a.rewritten_bullets[0]!.rewritten = "Led development of a React and AWS marketplace used by 5,000 students, boosting sales 40%.";
    const issues = checkGrounding(a, resume).join(" ");
    expect(issues).toMatch(/numbers not in the original \(5000, 40\)/);
    expect(issues).toMatch(/aws/);
    expect(issues).toMatch(/exaggerate responsibility \(led\)/);
  });

  it("flags matched skills with no resume evidence", () => {
    const a = goodAnalysis();
    a.matched_skills.push({ skill: "Kubernetes", jd_priority: "preferred", evidence_type: "explicit", evidence: "Deployed clusters on Kubernetes" });
    expect(checkGrounding(a, resume).join(" ")).toMatch(/Kubernetes/);
  });
});

describe("prompts", () => {
  it("has three versioned prompts with unique ids and a JSON schema", () => {
    const ids = Object.values(PROMPTS).map((p) => p.id);
    expect(new Set(ids).size).toBe(3);
    expect(PROMPTS.v2.system).toMatch(/Never invent/);
    expect(modelResponseJsonSchema()).toHaveProperty("properties.criteria");
  });
});
