import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { DatasetSchema, loadDataset, validateDatasetSemantics, type Dataset } from "@/evaluation/datasets/dataset-schema";
import { consistencyByGroup, scoreStats } from "@/evaluation/metrics/consistency-metrics";
import { evaluateBullets, summarizeFabrication } from "@/evaluation/metrics/fabrication-metrics";
import { classifyResponse, jsonValidityRate } from "@/evaluation/metrics/json-metrics";
import { aggregateAlignment, scoreAlignment } from "@/evaluation/metrics/scoring-metrics";
import { prf, scoreSkills, skillsEquivalent } from "@/evaluation/metrics/skill-metrics";
import { generateReport } from "@/evaluation/reports/generate-report";
import { csvCell } from "@/evaluation/reports/export-csv";
import { runExperiment } from "@/evaluation/runners/run-experiment";
import { createClients } from "@/evaluation/cli";
import { ExperimentStore } from "@/evaluation/storage";
import { ModelError, type ModelClient } from "@/lib/ai/model-client";
import { PROMPTS } from "@/lib/prompts";
import type { ModelAnalysis } from "@/lib/validation/analysis.schema";

const { dataset, sha256 } = loadDataset();
const tc1 = dataset.cases.find((c) => c.id === "TC001")!;
const tmp = mkdtempSync(path.join(tmpdir(), "resumefit-eval-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

/** A grounded response for TC001 (all evidence quoted from the synthetic resume). */
function tc1Analysis(over: Partial<ModelAnalysis> = {}): ModelAnalysis {
  const crit = (score: number) => ({ score, reason: "Evidence-based reason." });
  return {
    jd_requirements: { required_skills: ["JavaScript", "React", "Node.js", "REST APIs", "SQL", "Git"], preferred_skills: ["Docker", "Jest", "AWS"] },
    resume_skills: ["JavaScript", "React", "Node.js", "PostgreSQL", "Docker", "Jest", "Git"],
    matched_skills: [
      { skill: "React", jd_priority: "required", evidence_type: "explicit", evidence: "Developed React components for the admin panel" },
      { skill: "REST API development", jd_priority: "required", evidence_type: "explicit", evidence: "Built REST APIs with Node.js and Express.js" },
      { skill: "SQL (PostgreSQL)", jd_priority: "required", evidence_type: "inferred", evidence: "Implemented seat booking with PostgreSQL transactions" },
      { skill: "AWS", jd_priority: "preferred", evidence_type: "inferred", evidence: "Deployed the app using Docker containers" },
    ],
    missing_skills: [{ skill: "AWS", jd_priority: "preferred" }],
    rewritten_bullets: [
      { original: "Developed React components for the admin panel", rewritten: "Developed reusable React components for the admin panel." },
      { original: "Deployed the app using Docker containers", rewritten: "Led deployment of the app on AWS using Docker, serving 500 users." },
    ],
    criteria: {
      technical_skill_alignment: crit(34),
      experience_project_relevance: crit(21),
      education_qualifications: crit(13),
      role_responsibility_alignment: crit(12),
      additional_strengths: crit(4),
    },
    match_score: 84,
    ...over,
  };
}

function mockClient(name: string, responses: (string | Error)[]): ModelClient & { calls: number; lastUser: string } {
  const c = {
    name,
    calls: 0,
    lastUser: "",
    generationConfig: { temperature: 0.2 },
    async generate() {
      return "";
    },
    async generateDetailed(req: { user: string }) {
      c.calls++;
      c.lastUser = req.user;
      const next = responses.shift() ?? new ModelError("provider", "exhausted");
      if (next instanceof Error) throw next;
      return { text: next, usage: { inputTokens: 1000, outputTokens: 400, reasoningTokens: null } };
    },
  };
  return c;
}

describe("dataset", () => {
  it("has 25 valid, PII-free cases with consistent ground truth", () => {
    expect(dataset.cases).toHaveLength(25);
    expect(validateDatasetSemantics(dataset)).toEqual([]);
    expect(sha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it("detects inconsistent ground truth", () => {
    const broken: Dataset = structuredClone(dataset);
    broken.cases[0]!.ground_truth.matched_skills.push("Kubernetes");
    broken.cases[0]!.ground_truth.missing_skills = [];
    broken.cases[1]!.ground_truth.expected_evidence.push("text that is not in the resume");
    broken.cases[2]!.resume += "\nContact: someone@example.com";
    const problems = validateDatasetSemantics(DatasetSchema.parse(broken)).join("\n");
    expect(problems).toMatch(/TC001: matched skill "Kubernetes" is not a JD skill/);
    expect(problems).toMatch(/TC001: missing_skills/);
    expect(problems).toMatch(/TC002: evidence not verbatim/);
    expect(problems).toMatch(/TC003: contains contact-like PII/);
  });
});

describe("metrics", () => {
  it("JSON validity distinguishes parse, schema and required fields", () => {
    expect(classifyResponse("{oops").parseOk).toBe(false);
    const partial = classifyResponse(JSON.stringify({ matched_skills: [], missing_skills: [], rewritten_bullets: [], criteria: {}, match_score: 5 }));
    expect(partial).toMatchObject({ parseOk: true, schemaValid: false, requiredFieldsPresent: true });
    expect(classifyResponse(JSON.stringify(tc1Analysis())).schemaValid).toBe(true);
    expect(jsonValidityRate([{ status: "success", json_valid: true }, { status: "success", json_valid: false }, { status: "error", json_valid: false }])).toBe(50);
    expect(jsonValidityRate([])).toBeNull();
  });

  it("precision, recall and F1 with conservative normalization", () => {
    expect(skillsEquivalent("SQL", "PostgreSQL")).toBe(true);
    expect(skillsEquivalent("REST APIs", "REST API development")).toBe(true);
    expect(skillsEquivalent("Node.js", "NodeJS")).toBe(true);
    expect(skillsEquivalent("JavaScript", "Java")).toBe(false);
    expect(skillsEquivalent("React", "React Native")).toBe(false);
    expect(skillsEquivalent("SQL", "NoSQL")).toBe(false);
    const s = scoreSkills(["React", "SQL (PostgreSQL)", "AWS", "Kubernetes"], ["React", "SQL", "Git"]);
    expect(s).toMatchObject({ tp: 2, fp: 2, fn: 1, precision: 0.5, recall: 2 / 3 });
    expect(s.f1).toBeCloseTo((2 * 0.5 * (2 / 3)) / (0.5 + 2 / 3));
  });

  it("handles empty sets and ambiguous skills safely", () => {
    expect(prf(0, 0, 0)).toEqual({ precision: 1, recall: 1, f1: 1 });
    expect(prf(0, 3, 0)).toMatchObject({ precision: 0, recall: null, f1: 0 });
    expect(prf(0, 0, 2)).toMatchObject({ precision: null, recall: 0, f1: 0 });
    // Ambiguous predictions are neither rewarded nor penalized.
    expect(scoreSkills(["HTML", "SQL"], [], ["HTML", "SQL"])).toMatchObject({ tp: 0, fp: 0, fn: 0, f1: 1 });
  });

  it("score consistency statistics", () => {
    expect(scoreStats([70, 74, 78])).toMatchObject({ n: 3, mean: 74, sd: 4, min: 70, max: 78, range: 8 });
    expect(scoreStats([70]).sd).toBeNull();
    const rows = consistencyByGroup([
      { model: "m", prompt_version: "v2", test_case_id: "TC001", predicted_score: 80 },
      { model: "m", prompt_version: "v2", test_case_id: "TC001", predicted_score: 84 },
      { model: "m", prompt_version: "v2", test_case_id: "TC002", predicted_score: 20 },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ test_case_id: "TC001", mean: 82, range: 4 });
  });

  it("reference score comparison", () => {
    expect(scoreAlignment(90, { minimum: 80, maximum: 95 })).toEqual({ abs_error_from_midpoint: 2.5, within_range: true, distance_outside_range: 0 });
    expect(scoreAlignment(60, { minimum: 80, maximum: 95 })).toMatchObject({ within_range: false, distance_outside_range: 20 });
    expect(aggregateAlignment([{ predicted: 90, range: { minimum: 80, maximum: 100 } }, { predicted: 50, range: { minimum: 60, maximum: 80 } }])).toMatchObject({ mae: 10, within_range_pct: 50, mean_signed_error: -10 });
  });

  it("flags fabricated bullets but only counts human-confirmed ones", () => {
    const bullets = evaluateBullets(tc1Analysis(), tc1.resume, tc1.ground_truth.unsupported_claims);
    expect(bullets[0]!.status).toBe("supported"); // paraphrase ("reusable") is not fabrication
    expect(bullets[1]!.status).toBe("flagged");
    expect(bullets[1]!.heuristic_flags.map((f) => f.type).sort()).toEqual(["inflated_responsibility", "new_number", "new_technology"]);
    expect(bullets[1]!.ground_truth_terms).toEqual(expect.arrayContaining(["aws", "led"]));
    const recs = [{ run_id: "R1", fabrication_flags: bullets }];
    expect(summarizeFabrication(recs)).toMatchObject({ total_bullets: 2, flagged_bullets: 1, confirmed_fabricated: 0, unreviewed_flags: 1, flagged_rate: 50, confirmed_rate: null });
    expect(summarizeFabrication(recs, { "R1#1": { verdict: "fabricated" } })).toMatchObject({ confirmed_fabricated: 1, confirmed_rate: 50, unreviewed_flags: 0 });
  });

  it("escapes CSV cells", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell(null)).toBe("");
  });
});

describe("runner (mocked models)", () => {
  it("runs, logs without raw text, records metadata, tolerates failures and reports", async () => {
    const gemini = mockClient("gemini:mock", [JSON.stringify(tc1Analysis()), "{not json", new ModelError("provider", "x"), new ModelError("provider", "x")]);
    const store = new ExperimentStore("exp-a", tmp);
    const { records } = await runExperiment({
      name: "unit",
      clients: [gemini],
      promptVersions: ["v0", "v2"],
      dataset,
      datasetSha256: sha256,
      caseIds: ["TC001"],
      repeats: 1,
      concurrency: 1,
      retries: 1,
      store,
    });
    // v0 → valid, v2 → invalid JSON? order is v0 then v2: first call valid, second "{not json"
    expect(records.map((r) => [r.prompt_version, r.status, r.json_valid])).toEqual([["v0", "success", true], ["v2", "success", false]]);
    const ok = records[0]!;
    expect(ok).toMatchObject({ test_case_id: "TC001", model: "gemini:mock", prompt_id: PROMPTS.v0.id, predicted_score: 84, input_tokens: 1000, output_tokens: 400, estimated_cost_usd: null, first_pass_accepted: false });
    expect(ok.skill!.false_positives).toEqual(["AWS"]);

    // The model only ever saw anonymized synthetic text; the log has no resume/JD text.
    const log = readFileSync(path.join(store.dir, "runs.jsonl"), "utf8");
    expect(log).not.toContain("Built REST APIs with Node.js and Express.js for an order tracking dashboard");
    expect(log).not.toContain("Responsibilities: build frontend features");

    // Reproducibility metadata
    const m = store.readManifest();
    expect(m).toMatchObject({ dataset: { version: "1.0.0", sha256, case_ids: ["TC001"] }, rubric: { maxima: { technical_skill_alignment: 40 } }, repeats: 1, retries: 1 });
    expect(m.prompts.v2!.id).toBe(PROMPTS.v2.id);
    expect(m.prompts.v2!.system_sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(m.models[0]).toEqual({ name: "gemini:mock", generation_config: { temperature: 0.2 } });

    // Never overwrite an experiment
    expect(() => store.create(m)).toThrow(/refusing to overwrite/);

    // Reports: CSV + Markdown + charts
    const { files } = generateReport(store, dataset);
    const csv = readFileSync(path.join(store.dir, "results.csv"), "utf8").trim().split("\n");
    expect(csv).toHaveLength(3);
    expect(csv[0]).toMatch(/^experiment_id,run_id,test_case_id,model,prompt_version/);
    const md = readFileSync(path.join(store.dir, "report.md"), "utf8");
    expect(md).toMatch(/## A\. Prompt comparison/);
    expect(md).toMatch(/\| JSON validity \| 100\.0% \| 0\.0% \|/);
    expect(md).toMatch(/Model comparison[\s\S]*Pending: only one model/);
    expect(md).toMatch(/pending review/);
    expect(files.some((f) => f.endsWith("skill-f1-by-prompt.svg"))).toBe(true);
    expect(readFileSync(path.join(store.dir, "review-queue.md"), "utf8")).toMatch(/Led deployment of the app on AWS/);
  });

  it("records API failures and resumes a partial experiment", async () => {
    const failing = mockClient("gemini:mock", [new ModelError("timeout", "t"), new ModelError("timeout", "t")]);
    const store = new ExperimentStore("exp-b", tmp);
    const first = await runExperiment({ name: "partial", clients: [failing], promptVersions: ["v2"], dataset, datasetSha256: sha256, caseIds: ["TC001", "TC002"], concurrency: 1, retries: 0, store });
    expect(first.records.map((r) => [r.status, r.error_code])).toEqual([["error", "MODEL_TIMEOUT"], ["error", "MODEL_TIMEOUT"]]);
    expect(generateReport(store, dataset).files.some((f) => f.endsWith("report.md"))).toBe(true);
    expect(readFileSync(path.join(store.dir, "report.md"), "utf8")).toMatch(/Results pending/);

    // Resume: only incomplete jobs run again, appended to the same log.
    const recovering = mockClient("gemini:mock", [JSON.stringify(tc1Analysis()), "{}"]);
    await runExperiment({ name: "partial", clients: [recovering], promptVersions: ["v2"], dataset, datasetSha256: sha256, caseIds: ["TC001", "TC002"], concurrency: 1, retries: 0, store, resumeId: "exp-b" });
    expect(recovering.calls).toBe(2);
    expect(store.readRuns()).toHaveLength(4);
  });

  it("skips providers with missing API keys", () => {
    const saved = { g: process.env.GEMINI_API_KEY, o: process.env.OPENAI_API_KEY };
    process.env.GEMINI_API_KEY = "";
    process.env.OPENAI_API_KEY = "";
    try {
      const { clients, skipped } = createClients(["gemini", "openai"]);
      expect(clients).toHaveLength(0);
      expect(skipped.map((s) => s.provider)).toEqual(["gemini", "openai"]);
    } finally {
      process.env.GEMINI_API_KEY = saved.g;
      process.env.OPENAI_API_KEY = saved.o;
    }
  });
});
