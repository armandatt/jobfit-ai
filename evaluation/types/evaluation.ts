import type { PromptVersion } from "@/lib/prompts/prompt-types";
import type { CriterionKey } from "@/lib/scoring/rubric";
import type { BulletFlagType } from "@/lib/validation/grounding";

export type RunStatus = "success" | "error";

/** Per-bullet fabrication evidence. Contains flag terms only, never resume text. */
export interface BulletEvaluation {
  index: number;
  heuristic_flags: { type: BulletFlagType; terms: string[] }[];
  /** Dataset `unsupported_claims` terms introduced by the rewrite. */
  ground_truth_terms: string[];
  status: "supported" | "flagged";
}

/** One model call. Written as a JSON line; no raw resume/JD text, and synthetic ids only. */
export interface RunRecord {
  experiment_id: string;
  run_id: string;
  test_case_id: string;
  model: string;
  prompt_version: PromptVersion;
  prompt_id: string;
  repeat_index: number;
  timestamp: string;
  status: RunStatus;
  error_code: string | null;
  latency_ms: number | null;
  /** Request attempts made by the runner (transient-error retries). */
  attempts: number;
  input_tokens: number | null;
  output_tokens: number | null;
  reasoning_tokens: number | null;
  estimated_cost_usd: number | null;
  json_parse_ok: boolean;
  json_valid: boolean;
  /** Required top-level fields present (even if the full schema failed). */
  required_fields_present: boolean;
  schema_errors: string[];
  /** Backend-computed sum of criterion scores (null if invalid). */
  predicted_score: number | null;
  model_reported_score: number | null;
  criterion_scores: Partial<Record<CriterionKey, number>>;
  matched_skills: string[];
  missing_skills: string[];
  rewritten_bullet_count: number;
  fabrication_flags: BulletEvaluation[];
  /** Production would accept this response without its corrective retry. */
  first_pass_accepted: boolean;
  skill: SkillScores | null;
  missing_skill: SkillScores | null;
}

export interface SkillScores {
  tp: number;
  fp: number;
  fn: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
  false_positives: string[];
  false_negatives: string[];
}

export interface ExperimentManifest {
  experiment_id: string;
  name: string;
  created_at: string;
  dataset: { id: string; version: string; sha256: string; review_status: string; case_ids: string[] };
  prompts: Record<string, { id: string; system_sha256: string }>;
  models: { name: string; generation_config: Record<string, unknown> }[];
  skipped_models: { provider: string; reason: string }[];
  rubric: { version: string; maxima: Record<string, number> };
  repeats: number;
  concurrency: number;
  retries: number;
  total_jobs: number;
  git: { commit: string | null; dirty: boolean | null };
  runtime: { node: string; platform: string };
  pricing: Record<string, { input_per_million: number; output_per_million: number; source: string }> | null;
  notes: string[];
}

/** Human verdicts for flagged bullets, keyed by `${run_id}#${bullet_index}`. */
export type ReviewVerdict = "fabricated" | "supported" | "uncertain";
export type ReviewFile = Record<string, { verdict: ReviewVerdict | null; note?: string }>;
