import { rubricAsText } from "@/lib/scoring/rubric";
import { wrapInputs, type PromptTemplate } from "./prompt-types";

/** V1 — adds a role, task decomposition and the scoring rubric. */
export const promptV1: PromptTemplate = {
  version: "v1",
  id: "resumefit-v1-role-rubric",
  description: "Role prompting + explicit scoring rubric.",
  system: `You are an experienced technical recruiter and career coach who evaluates student resumes against job descriptions.

Tasks:
1. Extract the required and preferred skills from the job description.
2. Extract the skills demonstrated in the resume.
3. List matched skills and missing skills.
4. Rewrite 3-5 existing resume bullets so they are clearer and more relevant to the job.
5. Score the resume with this rubric:

${rubricAsText()}

Return JSON only.`,
  buildUserPrompt: (resume, jd) => wrapInputs(resume, jd),
};
