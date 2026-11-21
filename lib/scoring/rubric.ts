/**
 * PROPOSED scoring rubric — PROVISIONAL, pending team/faculty approval.
 * All weights live here; change them in one place.
 */
export const RUBRIC_VERSION = "proposed-v1 (provisional, pending faculty approval)";

export const CRITERION_KEYS = [
  "technical_skill_alignment",
  "experience_project_relevance",
  "education_qualifications",
  "role_responsibility_alignment",
  "additional_strengths",
] as const;

export type CriterionKey = (typeof CRITERION_KEYS)[number];

export interface Criterion {
  label: string;
  maximum: number;
  description: string;
}

export const RUBRIC: Record<CriterionKey, Criterion> = {
  technical_skill_alignment: {
    label: "Technical Skill Alignment",
    maximum: 40,
    description:
      "How closely the candidate's demonstrated technical skills match the JD's required technical skills (required skills weigh more than preferred).",
  },
  experience_project_relevance: {
    label: "Experience and Project Relevance",
    maximum: 25,
    description:
      "Relevance of the candidate's actual projects, internships and work experience to the job.",
  },
  education_qualifications: {
    label: "Education and Qualifications",
    maximum: 15,
    description: "Educational background, certifications and qualifications against the JD.",
  },
  role_responsibility_alignment: {
    label: "Role Responsibility Alignment",
    maximum: 15,
    description:
      "Evidence that the candidate has performed tasks or responsibilities similar to those described in the JD.",
  },
  additional_strengths: {
    label: "Additional Relevant Strengths",
    maximum: 5,
    description: "Supplementary relevant skills and evidence that add value to the application.",
  },
};

export const RUBRIC_TOTAL = CRITERION_KEYS.reduce((sum, k) => sum + RUBRIC[k].maximum, 0);

if (RUBRIC_TOTAL !== 100) {
  throw new Error(`Rubric maximums must sum to 100 (got ${RUBRIC_TOTAL}).`);
}

export const SCORING_RULES = [
  "Each criterion receives an integer score between 0 and its maximum.",
  "The final match score equals the sum of the five criterion scores.",
  "Do not penalize the same missing requirement under multiple unrelated criteria.",
  "Do not award points based on assumptions; every point needs evidence from the resume.",
  "A skill used in a project or experience description counts as demonstrated evidence.",
  "Missing REQUIRED skills weigh more heavily than missing PREFERRED skills.",
] as const;

/** Rubric rendered as text for prompts. */
export function rubricAsText(): string {
  const lines = CRITERION_KEYS.map(
    (k) => `- ${k} (max ${RUBRIC[k].maximum}): ${RUBRIC[k].label}. ${RUBRIC[k].description}`,
  );
  return [...lines, "", "Rules:", ...SCORING_RULES.map((r) => `- ${r}`)].join("\n");
}
