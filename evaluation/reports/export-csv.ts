import type { RunRecord } from "@/evaluation/types/evaluation";

type Cell = string | number | boolean | null | undefined;

export function csvCell(v: Cell): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(header: string[], rows: Cell[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}

/** One row per model call. No resume/JD text; skills and flag terms only. */
export function runsToCsv(runs: RunRecord[]): string {
  const header = [
    "experiment_id", "run_id", "test_case_id", "model", "prompt_version", "prompt_id", "repeat_index", "timestamp", "status", "error_code",
    "latency_ms", "attempts", "input_tokens", "output_tokens", "reasoning_tokens", "estimated_cost_usd",
    "json_parse_ok", "json_valid", "required_fields_present", "first_pass_accepted",
    "predicted_score", "model_reported_score",
    "skill_precision", "skill_recall", "skill_f1", "skill_tp", "skill_fp", "skill_fn",
    "missing_skill_f1", "rewritten_bullets", "flagged_bullets", "matched_skills", "missing_skills", "fabrication_flag_terms",
  ];
  const rows = runs.map((r) => [
    r.experiment_id, r.run_id, r.test_case_id, r.model, r.prompt_version, r.prompt_id, r.repeat_index, r.timestamp, r.status, r.error_code,
    r.latency_ms, r.attempts, r.input_tokens, r.output_tokens, r.reasoning_tokens, r.estimated_cost_usd,
    r.json_parse_ok, r.json_valid, r.required_fields_present, r.first_pass_accepted,
    r.predicted_score, r.model_reported_score,
    r.skill?.precision, r.skill?.recall, r.skill?.f1, r.skill?.tp, r.skill?.fp, r.skill?.fn,
    r.missing_skill?.f1, r.rewritten_bullet_count, r.fabrication_flags.filter((b) => b.status === "flagged").length,
    r.matched_skills.join("; "), r.missing_skills.join("; "),
    r.fabrication_flags.flatMap((b) => [...b.heuristic_flags.flatMap((f) => f.terms.map((t) => `${f.type}:${t}`)), ...b.ground_truth_terms.map((t) => `gt:${t}`)]).join("; "),
  ]);
  return toCsv(header, rows);
}
