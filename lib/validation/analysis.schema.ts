import { z } from "zod";
import { CRITERION_KEYS, RUBRIC, type CriterionKey } from "@/lib/scoring/rubric";

const nonEmpty = z.string().trim().min(1);

/* ------------------------------------------------------------------ */
/* Internal model output (what Gemini must return)                     */
/* Richer than the public contract: keeps evidence for grounding checks */
/* ------------------------------------------------------------------ */

const priority = z.enum(["required", "preferred"]);

function criterionShape(maximum: number) {
  return z
    .object({
      score: z.number().int().min(0).max(maximum),
      reason: nonEmpty,
    })
    .strict();
}

const modelCriteriaShape = Object.fromEntries(
  CRITERION_KEYS.map((k) => [k, criterionShape(RUBRIC[k].maximum)]),
) as { [K in CriterionKey]: ReturnType<typeof criterionShape> };

export const ModelAnalysisSchema = z
  .object({
    jd_requirements: z
      .object({
        required_skills: z.array(nonEmpty),
        preferred_skills: z.array(nonEmpty),
      })
      .strict(),
    resume_skills: z.array(nonEmpty),
    matched_skills: z.array(
      z
        .object({
          skill: nonEmpty,
          jd_priority: priority,
          evidence_type: z.enum(["explicit", "inferred"]),
          evidence: nonEmpty.describe("Verbatim quote from the resume supporting this skill."),
        })
        .strict(),
    ),
    missing_skills: z.array(z.object({ skill: nonEmpty, jd_priority: priority }).strict()),
    rewritten_bullets: z
      .array(
        z
          .object({
            original: nonEmpty.describe("Verbatim original bullet from the resume."),
            rewritten: nonEmpty,
          })
          .strict(),
      )
      .max(5),
    criteria: z.object(modelCriteriaShape).strict(),
    match_score: z.number().int().min(0).max(100),
  })
  .strict();

export type ModelAnalysis = z.infer<typeof ModelAnalysisSchema>;

/** JSON Schema handed to Gemini's native structured output. */
export function modelResponseJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(ModelAnalysisSchema) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}

/* ------------------------------------------------------------------ */
/* Public 5-key contract (Milestone 1)                                  */
/* ------------------------------------------------------------------ */

function publicCriterion(key: CriterionKey) {
  const max = RUBRIC[key].maximum;
  return z
    .object({
      score: z.number().int().min(0).max(max),
      maximum: z.literal(max),
      reason: nonEmpty,
    })
    .strict();
}

const publicReasonsShape = Object.fromEntries(
  CRITERION_KEYS.map((k) => [k, publicCriterion(k)]),
) as { [K in CriterionKey]: ReturnType<typeof publicCriterion> };

export const AnalysisResultSchema = z
  .object({
    matched_skills: z.array(nonEmpty),
    missing_skills: z.array(nonEmpty),
    rewritten_bullets: z.array(nonEmpty).max(5),
    match_score: z.number().int().min(0).max(100),
    reasons: z.object(publicReasonsShape).strict(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const sum = CRITERION_KEYS.reduce((s, k) => s + v.reasons[k].score, 0);
    if (sum !== v.match_score) {
      ctx.addIssue({ code: "custom", message: `match_score ${v.match_score} != criteria sum ${sum}` });
    }
  });

export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;
