/**
 * Core experiment runner. Reuses the production pieces (normalize → anonymize → prompt →
 * provider → schema/grounding checks) but records the FIRST raw response of every call,
 * without the production corrective retry, so prompt versions are compared on equal terms.
 */
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import type { Dataset, TestCase } from "@/evaluation/datasets/dataset-schema";
import { evaluateBullets, reviewKey } from "@/evaluation/metrics/fabrication-metrics";
import { classifyResponse } from "@/evaluation/metrics/json-metrics";
import { scoreSkills } from "@/evaluation/metrics/skill-metrics";
import { ExperimentStore, newExperimentId } from "@/evaluation/storage";
import type { ExperimentManifest, RunRecord } from "@/evaluation/types/evaluation";
import { ModelError, type ModelClient } from "@/lib/ai/model-client";
import { anonymize } from "@/lib/preprocessing/anonymize";
import { normalizeText } from "@/lib/preprocessing/normalize";
import { getPrompt, PROMPTS } from "@/lib/prompts";
import type { PromptVersion } from "@/lib/prompts/prompt-types";
import { CRITERION_KEYS, RUBRIC, RUBRIC_VERSION } from "@/lib/scoring/rubric";
import { computeMatchScore, validateCriteria } from "@/lib/scoring/validate-score";
import { modelResponseJsonSchema } from "@/lib/validation/analysis.schema";
import { checkGrounding } from "@/lib/validation/grounding";

export type Pricing = ExperimentManifest["pricing"];

export interface RunOptions {
  name: string;
  clients: ModelClient[];
  skippedModels?: { provider: string; reason: string }[];
  promptVersions: PromptVersion[];
  dataset: Dataset;
  datasetSha256: string;
  caseIds?: string[];
  repeats?: number;
  concurrency?: number;
  /** Extra attempts after a transient provider failure (not after invalid output). */
  retries?: number;
  pricing?: Pricing;
  /** Continue an existing experiment: completed jobs are skipped. */
  resumeId?: string;
  store?: ExperimentStore;
  now?: () => Date;
  onProgress?: (done: number, total: number, r: RunRecord) => void;
  notes?: string[];
}

export interface Job {
  client: ModelClient;
  version: PromptVersion;
  tc: TestCase;
  repeat: number;
}

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

function gitInfo(): { commit: string | null; dirty: boolean | null } {
  try {
    const commit = execSync("git rev-parse HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    const dirty = execSync("git status --porcelain", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim().length > 0;
    return { commit, dirty };
  } catch {
    return { commit: null, dirty: null };
  }
}

export function buildManifest(id: string, o: RunOptions, cases: TestCase[], totalJobs: number): ExperimentManifest {
  return {
    experiment_id: id,
    name: o.name,
    created_at: (o.now?.() ?? new Date()).toISOString(),
    dataset: { id: o.dataset.dataset_id, version: o.dataset.version, sha256: o.datasetSha256, review_status: o.dataset.review_status, case_ids: cases.map((c) => c.id) },
    prompts: Object.fromEntries(o.promptVersions.map((v) => [v, { id: PROMPTS[v].id, system_sha256: sha(PROMPTS[v].system) }])),
    models: o.clients.map((c) => ({ name: c.name, generation_config: c.generationConfig ?? {} })),
    skipped_models: o.skippedModels ?? [],
    rubric: { version: RUBRIC_VERSION, maxima: Object.fromEntries(CRITERION_KEYS.map((k) => [k, RUBRIC[k].maximum])) },
    repeats: o.repeats ?? 1,
    concurrency: o.concurrency ?? 2,
    retries: o.retries ?? 1,
    total_jobs: totalJobs,
    git: gitInfo(),
    runtime: { node: process.version, platform: process.platform },
    pricing: o.pricing ?? null,
    notes: [
      "Each record is the FIRST raw model response; the production corrective retry is not applied.",
      "first_pass_accepted = response would pass production schema + score + grounding checks without a retry.",
      "Reference score ranges and ground truth are human-defined evaluation labels, not hiring outcomes.",
      ...(o.notes ?? []),
    ],
  };
}

function estimateCost(model: string, inTok: number | null, outTok: number | null, pricing: Pricing): number | null {
  const p = pricing?.[model];
  if (!p || inTok === null || outTok === null) return null; // never invent a cost
  return (inTok / 1e6) * p.input_per_million + (outTok / 1e6) * p.output_per_million;
}

/** Text of flagged bullets (synthetic-data snippets) for human review; kept OUT of runs.jsonl. */
export interface FlaggedBulletText {
  key: string;
  test_case_id: string;
  original: string;
  rewritten: string;
}

export async function executeJob(
  job: Job,
  experimentId: string,
  retries: number,
  pricing: Pricing,
  now: () => Date,
  onFlagged?: (b: FlaggedBulletText) => void,
): Promise<RunRecord> {
  const { client, version, tc, repeat } = job;
  const prompt = getPrompt(version);
  const resume = anonymize(normalizeText(tc.resume)).text;
  const jd = anonymize(normalizeText(tc.job_description), { detectName: false }).text;
  const req = { system: prompt.system, user: prompt.buildUserPrompt(resume, jd), responseSchema: modelResponseJsonSchema() };
  const run_id = `${tc.id}.${version}.${client.name.replace(/[^a-z0-9.-]/gi, "_")}.r${repeat}`;
  const base = {
    experiment_id: experimentId,
    run_id,
    test_case_id: tc.id,
    model: client.name,
    prompt_version: version,
    prompt_id: prompt.id,
    repeat_index: repeat,
    timestamp: now().toISOString(),
  };

  let attempts = 0;
  let lastError: string = "MODEL_ERROR";
  while (attempts <= retries) {
    attempts++;
    const t0 = performance.now();
    try {
      const res = client.generateDetailed ? await client.generateDetailed(req) : { text: await client.generate(req), usage: { inputTokens: null, outputTokens: null, reasoningTokens: null } };
      const latency_ms = Math.round(performance.now() - t0);
      const cls = classifyResponse(res.text);
      const a = cls.analysis;
      const gt = tc.ground_truth;
      const scoreIssues = a ? validateCriteria(a.criteria) : [];
      const grounding = a ? checkGrounding(a, resume) : [];
      const fabrication_flags = a ? evaluateBullets(a, resume, gt.unsupported_claims) : [];
      for (const b of fabrication_flags) {
        if (b.status === "flagged" && a) {
          const src = a.rewritten_bullets[b.index]!;
          onFlagged?.({ key: reviewKey(run_id, b.index), test_case_id: tc.id, original: src.original, rewritten: src.rewritten });
        }
      }
      return {
        ...base,
        status: "success",
        error_code: null,
        latency_ms,
        attempts,
        input_tokens: res.usage.inputTokens,
        output_tokens: res.usage.outputTokens,
        reasoning_tokens: res.usage.reasoningTokens,
        estimated_cost_usd: estimateCost(client.name, res.usage.inputTokens, res.usage.outputTokens, pricing),
        json_parse_ok: cls.parseOk,
        json_valid: cls.schemaValid,
        required_fields_present: cls.requiredFieldsPresent,
        schema_errors: cls.errors,
        predicted_score: a ? computeMatchScore(a.criteria) : null,
        model_reported_score: a?.match_score ?? null,
        criterion_scores: a ? Object.fromEntries(CRITERION_KEYS.map((k) => [k, a.criteria[k].score])) : {},
        matched_skills: a?.matched_skills.map((m) => m.skill) ?? [],
        missing_skills: a?.missing_skills.map((m) => m.skill) ?? [],
        rewritten_bullet_count: a?.rewritten_bullets.length ?? 0,
        fabrication_flags,
        first_pass_accepted: Boolean(a) && scoreIssues.length === 0 && grounding.length === 0,
        skill: a ? scoreSkills(a.matched_skills.map((m) => m.skill), gt.matched_skills, gt.ambiguous_skills) : null,
        missing_skill: a ? scoreSkills(a.missing_skills.map((m) => m.skill), gt.missing_skills, gt.ambiguous_skills) : null,
      };
    } catch (err) {
      lastError = err instanceof ModelError ? (err.kind === "timeout" ? "MODEL_TIMEOUT" : err.kind === "config" ? "CONFIG_ERROR" : "MODEL_ERROR") : "UNEXPECTED_ERROR";
      if (lastError === "CONFIG_ERROR") break; // retrying won't help
    }
  }
  return {
    ...base,
    status: "error",
    error_code: lastError,
    latency_ms: null,
    attempts,
    input_tokens: null,
    output_tokens: null,
    reasoning_tokens: null,
    estimated_cost_usd: null,
    json_parse_ok: false,
    json_valid: false,
    required_fields_present: false,
    schema_errors: [],
    predicted_score: null,
    model_reported_score: null,
    criterion_scores: {},
    matched_skills: [],
    missing_skills: [],
    rewritten_bullet_count: 0,
    fabrication_flags: [],
    first_pass_accepted: false,
    skill: null,
    missing_skill: null,
  };
}

export function planJobs(o: RunOptions): { cases: TestCase[]; jobs: Job[] } {
  const cases = o.caseIds?.length ? o.dataset.cases.filter((c) => o.caseIds!.includes(c.id)) : o.dataset.cases;
  const unknown = (o.caseIds ?? []).filter((id) => !o.dataset.cases.some((c) => c.id === id));
  if (unknown.length) throw new Error(`Unknown test case id(s): ${unknown.join(", ")}`);
  const jobs: Job[] = [];
  for (const client of o.clients)
    for (const version of o.promptVersions)
      for (const tc of cases) for (let repeat = 1; repeat <= (o.repeats ?? 1); repeat++) jobs.push({ client, version, tc, repeat });
  return { cases, jobs };
}

/** Runs all jobs with a concurrency limit, appending each record as soon as it completes. */
export async function runExperiment(o: RunOptions): Promise<{ store: ExperimentStore; records: RunRecord[] }> {
  if (o.clients.length === 0) throw new Error("No model clients available (check API keys).");
  const now = o.now ?? (() => new Date());
  const { cases, jobs } = planJobs(o);
  const id = o.resumeId ?? newExperimentId(o.name, now());
  const store = o.store ?? new ExperimentStore(id);

  let pending = jobs;
  if (o.resumeId) {
    if (!store.exists()) throw new Error(`Experiment ${o.resumeId} not found.`);
    const done = new Set(store.readRuns().filter((r) => r.status === "success").map((r) => r.run_id));
    pending = jobs.filter((j) => !done.has(`${j.tc.id}.${j.version}.${j.client.name.replace(/[^a-z0-9.-]/gi, "_")}.r${j.repeat}`));
  } else {
    store.create(buildManifest(store.id, o, cases, jobs.length));
  }

  const records: RunRecord[] = [];
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < pending.length) {
      const job = pending[next++]!;
      const r = await executeJob(job, store.id, o.retries ?? 1, o.pricing ?? null, now, (b) => store.appendFlaggedBullet(b));
      store.appendRun(r);
      records.push(r);
      o.onProgress?.(++done, pending.length, r);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(o.concurrency ?? 2, pending.length || 1)) }, worker));

  const flaggedKeys = store
    .readRuns()
    .flatMap((r) => r.fabrication_flags.filter((b) => b.status === "flagged").map((b) => reviewKey(r.run_id, b.index)));
  if (flaggedKeys.length) store.mergeReviewTemplate(flaggedKeys);
  return { store, records };
}
