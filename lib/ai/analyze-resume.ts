import { anonymize } from "@/lib/preprocessing/anonymize";
import { normalizeText } from "@/lib/preprocessing/normalize";
import { correctionInstruction, getPrompt } from "@/lib/prompts";
import { CRITERION_KEYS, RUBRIC, RUBRIC_VERSION } from "@/lib/scoring/rubric";
import { computeMatchScore, validateCriteria } from "@/lib/scoring/validate-score";
import {
  AnalysisResultSchema,
  ModelAnalysisSchema,
  modelResponseJsonSchema,
  type AnalysisResult,
  type ModelAnalysis,
} from "@/lib/validation/analysis.schema";
import { checkGrounding } from "@/lib/validation/grounding";
import { AnalyzeRequestSchema } from "@/lib/validation/request.schema";
import type { AnalysisMetadata, AnalyzeErrorCode } from "@/types/analysis";
import { ModelError, type ModelClient } from "./model-client";

export const MAX_ATTEMPTS = 2; // first try + one corrective retry

export class AnalysisError extends Error {
  constructor(
    readonly code: AnalyzeErrorCode,
    message: string,
    readonly details?: string[],
  ) {
    super(message);
    this.name = "AnalysisError";
  }
}

export interface AnalysisOutput {
  data: AnalysisResult;
  metadata: AnalysisMetadata;
}

type Validation = { ok: true; value: ModelAnalysis } | { ok: false; issues: string[] };

/** Parse + schema + score-range + grounding checks on one raw model response. */
export function validateModelResponse(raw: string, anonymizedResume: string): Validation {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { ok: false, issues: ["Response was not valid JSON."] };
  }
  const parsed = ModelAnalysisSchema.safeParse(json);
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.slice(0, 15).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  const issues = [...validateCriteria(parsed.data.criteria), ...checkGrounding(parsed.data, anonymizedResume)];
  return issues.length ? { ok: false, issues } : { ok: true, value: parsed.data };
}

function toPublic(a: ModelAnalysis): { data: AnalysisResult; warnings: string[] } {
  const warnings: string[] = [];
  const match_score = computeMatchScore(a.criteria);
  if (a.match_score !== match_score) {
    warnings.push(`Model total (${a.match_score}) replaced by backend criteria sum (${match_score}).`);
  }
  if (a.rewritten_bullets.length < 3) {
    warnings.push(`Only ${a.rewritten_bullets.length} bullet(s) rewritten: resume has too little source material.`);
  }
  const reasons = Object.fromEntries(
    CRITERION_KEYS.map((k) => [k, { score: a.criteria[k].score, maximum: RUBRIC[k].maximum, reason: a.criteria[k].reason }]),
  );
  const data = AnalysisResultSchema.parse({
    matched_skills: a.matched_skills.map((m) => m.skill),
    missing_skills: a.missing_skills.map((m) => m.skill),
    rewritten_bullets: a.rewritten_bullets.map((b) => b.rewritten),
    match_score,
    reasons,
  });
  return { data, warnings };
}

export async function analyzeResume(input: unknown, client: ModelClient): Promise<AnalysisOutput> {
  const req = AnalyzeRequestSchema.safeParse(input);
  if (!req.success) {
    throw new AnalysisError("INVALID_INPUT", "Invalid request.", req.error.issues.map((i) => i.message));
  }
  const { resumeText, jobDescription, promptVersion } = req.data;

  // PII is removed BEFORE anything leaves the server.
  const resume = anonymize(normalizeText(resumeText));
  const jd = anonymize(normalizeText(jobDescription), { detectName: false });
  const redactions: Record<string, number> = { ...resume.redactions };
  for (const [k, v] of Object.entries(jd.redactions)) redactions[k] = (redactions[k] ?? 0) + v;

  const prompt = getPrompt(promptVersion);
  const baseUser = prompt.buildUserPrompt(resume.text, jd.text);
  const responseSchema = modelResponseJsonSchema();

  let lastIssues: string[] = [];
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const user = attempt === 1 ? baseUser : `${baseUser}\n\n${correctionInstruction(lastIssues)}`;
    let raw: string;
    try {
      raw = await client.generate({ system: prompt.system, user, responseSchema });
    } catch (err) {
      if (err instanceof ModelError) {
        const code = err.kind === "timeout" ? "MODEL_TIMEOUT" : err.kind === "config" ? "CONFIG_ERROR" : "MODEL_ERROR";
        throw new AnalysisError(code, err.message);
      }
      throw new AnalysisError("MODEL_ERROR", "Model request failed.");
    }

    const result = validateModelResponse(raw, resume.text);
    if (result.ok) {
      const { data, warnings } = toPublic(result.value);
      return {
        data,
        metadata: {
          model: client.name,
          promptVersion,
          rubricVersion: RUBRIC_VERSION,
          attempts: attempt,
          missingRequired: result.value.missing_skills.filter((s) => s.jd_priority === "required").map((s) => s.skill),
          missingPreferred: result.value.missing_skills.filter((s) => s.jd_priority === "preferred").map((s) => s.skill),
          redactions,
          warnings,
        },
      };
    }
    lastIssues = result.issues;
  }

  throw new AnalysisError(
    "INVALID_MODEL_OUTPUT",
    `Model output failed validation after ${MAX_ATTEMPTS} attempts.`,
    lastIssues,
  );
}
