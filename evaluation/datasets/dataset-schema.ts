import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

export const DATASET_PATH = path.join(process.cwd(), "evaluation/datasets/synthetic-cases.json");

const skillList = z.array(z.string().trim().min(1));

export const GroundTruthSchema = z
  .object({
    required_skills: skillList,
    preferred_skills: skillList,
    matched_skills: skillList,
    missing_skills: skillList,
    ambiguous_skills: skillList,
    expected_evidence: skillList,
    unsupported_claims: skillList,
    reference_score_range: z.object({ minimum: z.number().int().min(0).max(100), maximum: z.number().int().min(0).max(100) }).strict(),
  })
  .strict();

export const TestCaseSchema = z
  .object({
    id: z.string().regex(/^TC\d{3}$/),
    scenario: z.string().min(1),
    resume: z.string().min(20),
    job_description: z.string().min(20),
    ground_truth: GroundTruthSchema,
    notes: z.string(),
  })
  .strict();

export const DatasetSchema = z
  .object({
    dataset_id: z.string(),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    created: z.string(),
    provenance: z.string(),
    review_status: z.string(),
    conventions: z.array(z.string()),
    cases: z.array(TestCaseSchema).min(1),
  })
  .strict();

export type Dataset = z.infer<typeof DatasetSchema>;
export type TestCase = z.infer<typeof TestCaseSchema>;
export type GroundTruth = z.infer<typeof GroundTruthSchema>;

const lc = (s: string) => s.trim().toLowerCase();
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const PHONE_RUN = /\+?\d[\d\s().-]{8,}\d/g;
const hasPhone = (t: string) => (t.match(PHONE_RUN) ?? []).some((m) => m.replace(/\D/g, "").length >= 10);
const PROFILE = /(linkedin|github)\.com\//i;

/** Semantic checks Zod can't express. Returns problems; empty means the dataset is consistent. */
export function validateDatasetSemantics(ds: Dataset): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  for (const c of ds.cases) {
    const p = (m: string) => problems.push(`${c.id}: ${m}`);
    if (ids.has(c.id)) p("duplicate id");
    ids.add(c.id);
    const gt = c.ground_truth;
    const jdSkills = new Set([...gt.required_skills, ...gt.preferred_skills].map(lc));
    for (const s of gt.matched_skills) if (!jdSkills.has(lc(s))) p(`matched skill "${s}" is not a JD skill`);
    for (const s of gt.ambiguous_skills) if (!jdSkills.has(lc(s))) p(`ambiguous skill "${s}" is not a JD skill`);
    const matched = new Set(gt.matched_skills.map(lc));
    const ambiguous = new Set(gt.ambiguous_skills.map(lc));
    for (const s of ambiguous) if (matched.has(s)) p(`"${s}" is both matched and ambiguous`);
    const expectedMissing = [...gt.required_skills, ...gt.preferred_skills].filter((s) => !matched.has(lc(s)) && !ambiguous.has(lc(s))).map(lc).sort();
    if (JSON.stringify(expectedMissing) !== JSON.stringify(gt.missing_skills.map(lc).sort())) p("missing_skills != JD skills - matched - ambiguous");
    for (const e of gt.expected_evidence) if (!c.resume.includes(e)) p(`evidence not verbatim in resume: "${e.slice(0, 40)}"`);
    for (const t of gt.unsupported_claims) if (t !== lc(t)) p(`unsupported claim term must be lowercase: "${t}"`);
    const { minimum, maximum } = gt.reference_score_range;
    if (minimum > maximum) p("reference_score_range minimum > maximum");
    for (const text of [c.resume, c.job_description]) {
      if (EMAIL.test(text) || hasPhone(text) || PROFILE.test(text)) p("contains contact-like PII (email/phone/profile URL)");
    }
  }
  return problems;
}

export function loadDataset(file = DATASET_PATH): { dataset: Dataset; sha256: string } {
  const raw = readFileSync(file, "utf8");
  const dataset = DatasetSchema.parse(JSON.parse(raw));
  const problems = validateDatasetSemantics(dataset);
  if (problems.length) throw new Error(`Dataset failed validation:\n- ${problems.join("\n- ")}`);
  return { dataset, sha256: createHash("sha256").update(raw).digest("hex") };
}
