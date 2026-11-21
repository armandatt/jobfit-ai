/**
 * Builds summary.json, results.csv, case-results.csv, report.md and charts/*.svg
 * from an experiment's runs.jsonl. Only real recorded runs are used; empty data
 * produces an explicit "pending" report instead of charts.
 */
import { consistencyByGroup, scoreStats } from "@/evaluation/metrics/consistency-metrics";
import { reviewKey, summarizeFabrication, type FabricationSummary } from "@/evaluation/metrics/fabrication-metrics";
import { jsonValidityRate } from "@/evaluation/metrics/json-metrics";
import { aggregateAlignment, latencyStats } from "@/evaluation/metrics/scoring-metrics";
import { macroF1, microAverage } from "@/evaluation/metrics/skill-metrics";
import type { Dataset } from "@/evaluation/datasets/dataset-schema";
import { ExperimentStore } from "@/evaluation/storage";
import type { ExperimentManifest, ReviewFile, RunRecord } from "@/evaluation/types/evaluation";
import { barChart, rangeChart } from "./charts";
import { runsToCsv, toCsv } from "./export-csv";

const PROMPT_ORDER = ["v0", "v1", "v2"];

export interface GroupMetrics {
  model: string;
  prompt_version: string;
  runs: number;
  api_success: number;
  api_errors: number;
  json_validity_pct: number | null;
  first_pass_acceptance_pct: number | null;
  skill_precision: number | null;
  skill_recall: number | null;
  skill_f1_micro: number | null;
  skill_f1_macro: number | null;
  missing_skill_f1_micro: number | null;
  fabrication: FabricationSummary;
  score_mae: number | null;
  score_within_range_pct: number | null;
  score_mean_signed_error: number | null;
  latency_mean_ms: number | null;
  latency_median_ms: number | null;
  latency_p95_ms: number | null;
  input_tokens_total: number | null;
  output_tokens_total: number | null;
  estimated_cost_usd_total: number | null;
}

const sumOrNull = (vals: (number | null)[]) => (vals.length && vals.every((v) => v !== null) ? vals.reduce((a, b) => a! + b!, 0)! : null);

export function groupMetrics(runs: RunRecord[], dataset: Dataset, reviews: ReviewFile): GroupMetrics[] {
  const byCase = new Map(dataset.cases.map((c) => [c.id, c]));
  const groups = new Map<string, RunRecord[]>();
  for (const r of runs) {
    const k = `${r.model}|${r.prompt_version}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.entries()]
    .map(([k, rs]) => {
      const [model, prompt_version] = k.split("|") as [string, string];
      const ok = rs.filter((r) => r.status === "success");
      const valid = ok.filter((r) => r.json_valid);
      const skills = valid.map((r) => r.skill!).filter(Boolean);
      const missing = valid.map((r) => r.missing_skill!).filter(Boolean);
      const align = aggregateAlignment(
        valid.filter((r) => r.predicted_score !== null).map((r) => ({ predicted: r.predicted_score!, range: byCase.get(r.test_case_id)!.ground_truth.reference_score_range })),
      );
      const lat = latencyStats(ok.map((r) => r.latency_ms!).filter((v) => v !== null));
      const micro = microAverage(skills);
      return {
        model,
        prompt_version,
        runs: rs.length,
        api_success: ok.length,
        api_errors: rs.length - ok.length,
        json_validity_pct: jsonValidityRate(rs),
        first_pass_acceptance_pct: ok.length ? (ok.filter((r) => r.first_pass_accepted).length / ok.length) * 100 : null,
        skill_precision: micro.precision,
        skill_recall: micro.recall,
        skill_f1_micro: micro.f1,
        skill_f1_macro: macroF1(skills),
        missing_skill_f1_micro: microAverage(missing).f1,
        fabrication: summarizeFabrication(valid, reviews),
        score_mae: align.mae,
        score_within_range_pct: align.within_range_pct,
        score_mean_signed_error: align.mean_signed_error,
        latency_mean_ms: lat.mean,
        latency_median_ms: lat.median,
        latency_p95_ms: lat.p95,
        input_tokens_total: sumOrNull(ok.map((r) => r.input_tokens)),
        output_tokens_total: sumOrNull(ok.map((r) => r.output_tokens)),
        estimated_cost_usd_total: sumOrNull(ok.map((r) => r.estimated_cost_usd)),
      };
    })
    .sort((a, b) => a.model.localeCompare(b.model) || PROMPT_ORDER.indexOf(a.prompt_version) - PROMPT_ORDER.indexOf(b.prompt_version));
}

const n = (v: number | null | undefined, d = 1, unit = "") => (v === null || v === undefined ? "n/a" : `${v.toFixed(d)}${unit}`);
const pct = (v: number | null) => n(v, 1, "%");
const ratio = (v: number | null) => n(v, 3);

function mdTable(header: string[], rows: string[][]): string {
  return [`| ${header.join(" | ")} |`, `|${header.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
}

const METRIC_ROWS: [string, (g: GroupMetrics) => string][] = [
  ["Runs (API success / total)", (g) => `${g.api_success} / ${g.runs}`],
  ["JSON validity", (g) => pct(g.json_validity_pct)],
  ["First-pass acceptance (no retry needed)", (g) => pct(g.first_pass_acceptance_pct)],
  ["Skill precision (micro)", (g) => ratio(g.skill_precision)],
  ["Skill recall (micro)", (g) => ratio(g.skill_recall)],
  ["Skill F1 (micro)", (g) => ratio(g.skill_f1_micro)],
  ["Skill F1 (macro)", (g) => ratio(g.skill_f1_macro)],
  ["Missing-skill F1 (micro)", (g) => ratio(g.missing_skill_f1_micro)],
  ["Bullets flagged for review", (g) => `${g.fabrication.flagged_bullets} / ${g.fabrication.total_bullets} (${pct(g.fabrication.flagged_rate)})`],
  ["Confirmed fabrication (human-reviewed)", (g) => (g.fabrication.confirmed_rate === null ? `pending review (${g.fabrication.unreviewed_flags} unreviewed)` : pct(g.fabrication.confirmed_rate))],
  ["Score MAE vs reference midpoint", (g) => n(g.score_mae)],
  ["Scores within reference range", (g) => pct(g.score_within_range_pct)],
  ["Mean signed score error", (g) => n(g.score_mean_signed_error)],
  ["Latency mean / median / p95 (s)", (g) => `${n(g.latency_mean_ms && g.latency_mean_ms / 1000)} / ${n(g.latency_median_ms && g.latency_median_ms / 1000)} / ${n(g.latency_p95_ms && g.latency_p95_ms / 1000)}`],
  ["Tokens in / out (total)", (g) => `${g.input_tokens_total ?? "unavailable"} / ${g.output_tokens_total ?? "unavailable"}`],
  ["Estimated cost (USD)", (g) => (g.estimated_cost_usd_total === null ? "unavailable (no verified pricing configured)" : `$${g.estimated_cost_usd_total.toFixed(4)}`)],
];

export function generateReport(store: ExperimentStore, dataset: Dataset): { files: string[]; groups: GroupMetrics[] } {
  const manifest: ExperimentManifest = store.readManifest();
  const runs = store.readRuns();
  const reviews = store.readReviews();
  const files: string[] = [];
  const groups = groupMetrics(runs, dataset, reviews);
  const models = [...new Set(groups.map((g) => g.model))];
  const prompts = PROMPT_ORDER.filter((p) => groups.some((g) => g.prompt_version === p));
  const anyValid = runs.some((r) => r.json_valid);

  files.push(store.write("results.csv", runsToCsv(runs)));
  files.push(store.write("summary.json", JSON.stringify({ experiment_id: manifest.experiment_id, generated_at: new Date().toISOString(), groups }, null, 2) + "\n"));

  const md: string[] = [];
  md.push(`# Experiment report: ${manifest.name}`, "");
  md.push(`- **Experiment ID:** \`${manifest.experiment_id}\``);
  md.push(`- **Created:** ${manifest.created_at}`);
  md.push(`- **Dataset:** ${manifest.dataset.id} v${manifest.dataset.version} (sha256 \`${manifest.dataset.sha256.slice(0, 12)}…\`, ${manifest.dataset.case_ids.length} cases, status: **${manifest.dataset.review_status}**)`);
  md.push(`- **Models:** ${manifest.models.map((m) => `\`${m.name}\``).join(", ")}${manifest.skipped_models.length ? ` · skipped: ${manifest.skipped_models.map((s) => `${s.provider} (${s.reason})`).join(", ")}` : ""}`);
  md.push(`- **Prompts:** ${Object.entries(manifest.prompts).map(([v, p]) => `${v} = \`${p.id}\` (sha256 \`${p.system_sha256.slice(0, 10)}\`)`).join(", ")}`);
  md.push(`- **Rubric:** ${manifest.rubric.version}`);
  md.push(`- **Repeats:** ${manifest.repeats} · **Jobs planned:** ${manifest.total_jobs} · **Runs recorded:** ${runs.length}`);
  md.push(`- **Git:** ${manifest.git.commit ? `\`${manifest.git.commit.slice(0, 10)}\`${manifest.git.dirty ? " (uncommitted changes present)" : ""}` : "unknown"}`, "");
  md.push("> Ground truth and reference score ranges are human-defined evaluation labels for synthetic data, not hiring outcomes. Fabrication flags are automated heuristics; only human-reviewed verdicts count as confirmed fabrication.", "");
  if (manifest.dataset.review_status !== "verified") {
    md.push(`> **Dataset not yet independently verified** (status: ${manifest.dataset.review_status}). Treat metrics as provisional until the team reviews the ground truth.`, "");
  }

  if (!anyValid) {
    md.push("## Results pending", "", runs.length ? `No valid model responses yet (${runs.filter((r) => r.status === "error").length} failed calls). Charts are not generated.` : "No runs have been recorded for this experiment yet. Charts are not generated.", "");
    if (runs.length) md.push(mdTable(["Run", "Status", "Error"], runs.map((r) => [r.run_id, r.status, r.error_code ?? ""])));
    files.push(store.write("report.md", md.join("\n") + "\n"));
    return { files, groups };
  }

  // A. Prompt comparison (per model)
  md.push("## A. Prompt comparison", "");
  for (const model of models) {
    const gs = prompts.map((p) => groups.find((g) => g.model === model && g.prompt_version === p));
    md.push(`### \`${model}\``, "", mdTable(["Metric", ...prompts.map((p) => p.toUpperCase())], METRIC_ROWS.map(([label, f]) => [label, ...gs.map((g) => (g ? f(g) : "—"))])), "");
  }

  // B. Model comparison (per prompt), only when ≥ 2 models ran
  md.push("## B. Model comparison", "");
  if (models.length < 2) {
    md.push("Pending: only one model was run in this experiment. Configure `OPENAI_API_KEY` and run `npm run evaluate -- --preset model-comparison`.", "");
  } else {
    for (const p of prompts) {
      const gs = models.map((m) => groups.find((g) => g.model === m && g.prompt_version === p));
      md.push(`### Prompt ${p.toUpperCase()}`, "", mdTable(["Metric", ...models.map((m) => `\`${m}\``)], METRIC_ROWS.map(([label, f]) => [label, ...gs.map((g) => (g ? f(g) : "—"))])), "");
    }
    md.push("Provider differences: Gemini enforces the response schema natively; the OpenAI client sends the schema with `strict: false`, and Zod validates both afterwards. Generation settings are listed per model in `manifest.json`. The models are compared under the same prompts, not under identical decoding.", "");
  }

  // C. Test-case level
  md.push("## C. Test-case results", "");
  const caseRows: string[][] = [];
  const caseCsv: (string | number | null)[][] = [];
  for (const c of dataset.cases.filter((c) => manifest.dataset.case_ids.includes(c.id))) {
    for (const g of groups) {
      const rs = runs.filter((r) => r.test_case_id === c.id && r.model === g.model && r.prompt_version === g.prompt_version && r.json_valid);
      const scores = rs.map((r) => r.predicted_score!).filter((s) => s !== null);
      const f1s = rs.map((r) => r.skill?.f1).filter((v): v is number => v !== null && v !== undefined);
      const st = scoreStats(scores);
      const f1 = f1s.length ? f1s.reduce((a, b) => a + b, 0) / f1s.length : null;
      const flagged = rs.reduce((a, r) => a + r.fabrication_flags.filter((b) => b.status === "flagged").length, 0);
      const rr = c.ground_truth.reference_score_range;
      caseRows.push([c.id, `\`${g.model}\``, g.prompt_version.toUpperCase(), `${rr.minimum}–${rr.maximum}`, st.mean === null ? "invalid" : n(st.mean, 0), ratio(f1), String(flagged)]);
      caseCsv.push([c.id, c.scenario, g.model, g.prompt_version, rr.minimum, rr.maximum, st.mean, f1, flagged, rs.length]);
    }
  }
  md.push(mdTable(["Case", "Model", "Prompt", "Reference", "Score", "Skill F1", "Flagged bullets"], caseRows), "");
  files.push(store.write("case-results.csv", toCsv(["test_case_id", "scenario", "model", "prompt_version", "ref_min", "ref_max", "mean_score", "skill_f1", "flagged_bullets", "valid_runs"], caseCsv)));

  // D. Fabrication
  md.push("## D. Fabrication analysis", "");
  md.push(mdTable(
    ["Model", "Prompt", "Total bullets", "Auto-supported", "Flagged", "Confirmed fabricated", "Reviewed supported", "Uncertain", "Unreviewed"],
    groups.map((g) => [`\`${g.model}\``, g.prompt_version.toUpperCase(), String(g.fabrication.total_bullets), String(g.fabrication.total_bullets - g.fabrication.flagged_bullets), String(g.fabrication.flagged_bullets), String(g.fabrication.confirmed_fabricated), String(g.fabrication.reviewed_supported), String(g.fabrication.uncertain), String(g.fabrication.unreviewed_flags)]),
  ), "");
  const flaggedList = runs.flatMap((r) => r.fabrication_flags.filter((b) => b.status === "flagged").map((b) => ({ r, b })));
  if (flaggedList.length) {
    md.push("<details><summary>Flagged bullets (terms only)</summary>", "");
    md.push(mdTable(["Review key", "Heuristic flags", "Ground-truth terms", "Verdict"], flaggedList.map(({ r, b }) => [`\`${reviewKey(r.run_id, b.index)}\``, b.heuristic_flags.map((f) => `${f.type}(${f.terms.join(", ")})`).join("; ") || "—", b.ground_truth_terms.join(", ") || "—", reviews[reviewKey(r.run_id, b.index)]?.verdict ?? "unreviewed"])));
    md.push("", "</details>", "");
    md.push("To review: open `review-queue.md` in this folder, then set each verdict in `review.json` to `fabricated`, `supported` or `uncertain`, and re-run `npm run evaluate:report -- " + manifest.experiment_id + "`.", "");
    const texts = store.readFlaggedBullets();
    const queue = flaggedList.map(({ r, b }) => {
      const key = reviewKey(r.run_id, b.index);
      const t = texts.get(key);
      return [
        `### ${key}`,
        `- Flags: ${b.heuristic_flags.map((f) => `${f.type}(${f.terms.join(", ")})`).join("; ") || "—"}`,
        `- Ground-truth terms: ${b.ground_truth_terms.join(", ") || "—"}`,
        t ? `- Original: ${t.original}\n- Rewritten: ${t.rewritten}` : `- Bullet text unavailable; see ${r.test_case_id} in the dataset.`,
        `- Verdict: ${reviews[key]?.verdict ?? "unreviewed"}`,
        "",
      ].join("\n");
    });
    files.push(store.write("review-queue.md", `# Fabrication review queue: ${manifest.experiment_id}\n\nAll text below comes from the synthetic dataset. Set each verdict in \`review.json\` to fabricated, supported or uncertain.\n\n${queue.join("\n")}`));
  }

  // E. Consistency
  md.push("## E. Score consistency (repeated runs)", "");
  const cons = consistencyByGroup(runs.filter((r) => r.json_valid));
  if (!cons.length) {
    md.push("Pending: no test case was run more than once with valid output. Run `npm run evaluate -- --preset consistency`.", "");
  } else {
    md.push(mdTable(["Case", "Model", "Prompt", "Scores", "Mean", "SD", "Min", "Max", "Range"], cons.map((c) => [c.test_case_id, `\`${c.model}\``, c.prompt_version.toUpperCase(), c.scores.join(", "), n(c.mean), n(c.sd, 2), String(c.min), String(c.max), String(c.range)])), "");
    md.push("Repeated runs used the same model, prompt and generation settings. Differences between them reflect sampling variability; the model is not deterministic.", "");
  }

  // F. Latency
  md.push("## F. Latency and usage", "");
  md.push(mdTable(["Model", "Prompt", "Mean (s)", "Median (s)", "p95 (s)", "Input tokens", "Output tokens", "Cost (USD)"], groups.map((g) => [`\`${g.model}\``, g.prompt_version.toUpperCase(), n(g.latency_mean_ms && g.latency_mean_ms / 1000), n(g.latency_median_ms && g.latency_median_ms / 1000), n(g.latency_p95_ms && g.latency_p95_ms / 1000), String(g.input_tokens_total ?? "unavailable"), String(g.output_tokens_total ?? "unavailable"), g.estimated_cost_usd_total === null ? "unavailable" : g.estimated_cost_usd_total.toFixed(4)])), "");
  md.push("Latency is wall-clock time per request, including any provider-side transient retries. Token counts are exactly as reported by the provider. Cost is shown only when verified pricing is configured in `evaluation/pricing.json`.", "");

  // Charts (real data only)
  md.push("## Charts", "");
  const chart = (name: string, svg: string, alt: string) => {
    files.push(store.write(`charts/${name}.svg`, svg));
    md.push(`![${alt}](charts/${name}.svg)`, "");
  };
  for (const [i, model] of models.entries()) {
    const gs = prompts.map((p) => groups.find((g) => g.model === model && g.prompt_version === p) ?? null);
    const suffix = models.length > 1 ? `-${i + 1}` : "";
    const sub = `${model} · ${manifest.dataset.case_ids.length} synthetic cases`;
    chart(`skill-f1-by-prompt${suffix}`, barChart({ title: "Skill F1 (micro) by prompt version", subtitle: sub, categories: prompts.map((p) => p.toUpperCase()), series: [{ name: model, values: gs.map((g) => g?.skill_f1_micro ?? null) }], yMax: 1 }), `Skill F1 by prompt for ${model}`);
    chart(`json-validity-by-prompt${suffix}`, barChart({ title: "JSON validity by prompt version", subtitle: sub, categories: prompts.map((p) => p.toUpperCase()), series: [{ name: model, values: gs.map((g) => g?.json_validity_pct ?? null) }], yMax: 100, unit: "%" }), `JSON validity by prompt for ${model}`);
    chart(`fabrication-flagged-by-prompt${suffix}`, barChart({ title: "Bullets flagged for fabrication review", subtitle: `${sub} · automated flags, not confirmed fabrication`, categories: prompts.map((p) => p.toUpperCase()), series: [{ name: model, values: gs.map((g) => g?.fabrication.flagged_rate ?? null) }], yMax: 100, unit: "%" }), `Fabrication flag rate by prompt for ${model}`);
  }
  if (models.length >= 2) {
    chart("model-comparison-skill-f1", barChart({ title: "Skill F1 (micro): model comparison", subtitle: "Same prompts and cases", categories: prompts.map((p) => p.toUpperCase()), series: models.slice(0, 2).map((m) => ({ name: m, values: prompts.map((p) => groups.find((g) => g.model === m && g.prompt_version === p)?.skill_f1_micro ?? null) })), yMax: 1 }), "Gemini vs GPT skill F1");
  }
  if (cons.length) {
    chart("score-variation", rangeChart({ title: "Score variation across repeated runs", subtitle: "Dots = individual runs; line = min–max", rows: cons.map((c) => ({ label: `${c.test_case_id} · ${c.prompt_version.toUpperCase()}${models.length > 1 ? ` · ${c.model.split(":")[0]}` : ""}`, scores: c.scores })) }), "Score variation across repeated runs");
  }

  files.push(store.write("report.md", md.join("\n") + "\n"));
  return { files, groups };
}
