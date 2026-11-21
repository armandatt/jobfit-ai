import { wrapInputs, type PromptTemplate } from "./prompt-types";

/**
 * V0 — Milestone 1 baseline (minimal zero-shot instruction, no role, no rubric).
 * Kept intentionally simple as the comparison baseline.
 * NOTE: the response schema is still enforced by Gemini structured output so the
 * pipeline can parse every version; only the instructions differ.
 */
export const promptV0: PromptTemplate = {
  version: "v0",
  id: "resumefit-v0-baseline",
  description: "Milestone 1 baseline: plain zero-shot instruction.",
  system:
    "Compare the resume with the job description. List the matched skills and missing skills, " +
    "rewrite 3-5 resume bullet points, give a match score out of 100 and explain the score. Return JSON.",
  buildUserPrompt: (resume, jd) => wrapInputs(resume, jd),
};
