/**
 * Fabrication evaluation for rewritten bullets.
 * Automated checks only FLAG bullets for review; a flag is not proof of fabrication.
 * Confirmed fabrication requires a human verdict in the experiment's review.json.
 */
import type { BulletEvaluation, ReviewFile, RunRecord } from "@/evaluation/types/evaluation";
import { canonical } from "@/lib/preprocessing/normalize";
import type { ModelAnalysis } from "@/lib/validation/analysis.schema";
import { checkBullet } from "@/lib/validation/grounding";

function containsTerm(canonText: string, term: string): boolean {
  const t = canonical(term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![a-z0-9+#])${t}(?![a-z0-9+#])`).test(canonText);
}

/** Flags one response's bullets with production heuristics plus dataset-specific unsupported terms. */
export function evaluateBullets(analysis: ModelAnalysis, anonymizedResume: string, unsupportedTerms: string[]): BulletEvaluation[] {
  return analysis.rewritten_bullets.map((b, index) => {
    const heuristic_flags = checkBullet(b.original, b.rewritten, anonymizedResume).map(({ type, terms }) => ({ type, terms }));
    const orig = canonical(b.original);
    const rew = canonical(b.rewritten);
    const ground_truth_terms = unsupportedTerms.filter((t) => containsTerm(rew, t) && !containsTerm(orig, t));
    const flagged = heuristic_flags.length > 0 || ground_truth_terms.length > 0;
    return { index, heuristic_flags, ground_truth_terms, status: flagged ? "flagged" : "supported" };
  });
}

export const reviewKey = (runId: string, bulletIndex: number) => `${runId}#${bulletIndex}`;

export interface FabricationSummary {
  total_bullets: number;
  supported_bullets: number;
  flagged_bullets: number;
  confirmed_fabricated: number;
  reviewed_supported: number;
  uncertain: number;
  unreviewed_flags: number;
  /** flagged / total × 100. Automated upper-bound indicator, NOT confirmed fabrication. */
  flagged_rate: number | null;
  /** confirmed / total × 100. Null until every flag has been reviewed. */
  confirmed_rate: number | null;
}

export function summarizeFabrication(records: Pick<RunRecord, "run_id" | "fabrication_flags">[], reviews: ReviewFile = {}): FabricationSummary {
  let total = 0,
    flagged = 0,
    confirmed = 0,
    reviewedSupported = 0,
    uncertain = 0,
    unreviewed = 0;
  for (const r of records) {
    for (const b of r.fabrication_flags) {
      total++;
      if (b.status !== "flagged") continue;
      flagged++;
      const v = reviews[reviewKey(r.run_id, b.index)]?.verdict ?? null;
      if (v === "fabricated") confirmed++;
      else if (v === "supported") reviewedSupported++;
      else if (v === "uncertain") uncertain++;
      else unreviewed++;
    }
  }
  return {
    total_bullets: total,
    supported_bullets: total - flagged + reviewedSupported,
    flagged_bullets: flagged,
    confirmed_fabricated: confirmed,
    reviewed_supported: reviewedSupported,
    uncertain,
    unreviewed_flags: unreviewed,
    flagged_rate: total ? (flagged / total) * 100 : null,
    confirmed_rate: total && unreviewed === 0 ? (confirmed / total) * 100 : null,
  };
}
