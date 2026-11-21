import { CRITERION_KEYS, RUBRIC, type CriterionKey } from "./rubric";

export interface CriterionScore {
  score: number;
  reason: string;
}

export type CriteriaScores = Record<CriterionKey, CriterionScore>;

/** Returns human-readable issues; empty array means valid. */
export function validateCriteria(criteria: Partial<Record<string, CriterionScore>>): string[] {
  const issues: string[] = [];
  for (const key of CRITERION_KEYS) {
    const c = criteria[key];
    const max = RUBRIC[key].maximum;
    if (!c) {
      issues.push(`Criterion "${key}" is missing.`);
      continue;
    }
    if (!Number.isInteger(c.score)) issues.push(`Criterion "${key}" score must be an integer.`);
    if (c.score < 0 || c.score > max)
      issues.push(`Criterion "${key}" score ${c.score} is outside 0..${max}.`);
    if (!c.reason?.trim()) issues.push(`Criterion "${key}" needs a reason.`);
  }
  const extra = Object.keys(criteria).filter((k) => !(CRITERION_KEYS as readonly string[]).includes(k));
  if (extra.length) issues.push(`Unknown criteria: ${extra.join(", ")}.`);
  return issues;
}

/** Backend-computed total: the source of truth for match_score. */
export function computeMatchScore(criteria: CriteriaScores): number {
  const total = CRITERION_KEYS.reduce((sum, k) => sum + criteria[k].score, 0);
  if (!Number.isInteger(total) || total < 0 || total > 100) {
    throw new Error("Computed match score out of range.");
  }
  return total;
}
