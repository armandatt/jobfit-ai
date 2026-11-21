/**
 * Skill precision / recall / F1 against curated ground truth.
 * Normalization is deliberately conservative: aliases and "satisfies" relations are
 * explicit, and Java ≠ JavaScript, React ≠ React Native, SQL ≠ NoSQL are preserved.
 */
import type { SkillScores } from "@/evaluation/types/evaluation";

const ALIASES: Record<string, string> = {
  js: "javascript",
  ts: "typescript",
  "node": "node.js",
  nodejs: "node.js",
  "node js": "node.js",
  reactjs: "react",
  "react.js": "react",
  express: "express.js",
  expressjs: "express.js",
  postgres: "postgresql",
  golang: "go",
  sklearn: "scikit-learn",
  "scikit learn": "scikit-learn",
  ml: "machine learning",
  dl: "deep learning",
  k8s: "kubernetes",
  "rest api": "rest apis",
  rest: "rest apis",
  "restful apis": "rest apis",
  "restful api": "rest apis",
  "ci cd": "ci/cd",
  "continuous integration": "ci/cd",
  "unit tests": "unit testing",
  "unit test": "unit testing",
  websocket: "websockets",
  bash: "bash scripting",
  "data visualisation": "data visualization",
  "aws certified cloud practitioner": "aws certification",
};

/** A predicted skill on the right satisfies the ground-truth skill on the left. */
const SATISFIES: Record<string, string[]> = {
  sql: ["postgresql", "mysql", "sqlite", "sql server", "t-sql"],
  "ci/cd": ["github actions", "jenkins", "gitlab ci"],
  "unit testing": ["jest", "junit", "pytest"],
  "nosql databases": ["mongodb", "nosql", "dynamodb", "firebase"],
  "data visualization": ["power bi", "tableau"],
};

/** [base, compound]: the compound is a different skill (React ≠ React Native). */
const DISTINCT: [string, string][] = [
  ["react", "react native"],
  ["spring", "spring boot"],
];

const STOP = new Set(["and", "or", "the", "a", "an", "of", "in", "with", "using", "skills", "skill", "experience", "knowledge"]);

export function normalizeSkill(s: string): string {
  const base = s
    .toLowerCase()
    .replace(/\(.*?\)/g, " ") // "SQL (PostgreSQL)" → "sql"; the parenthetical is checked separately
    .replace(/[^a-z0-9+#./ -]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.$/, "");
  return ALIASES[base] ?? base;
}

function tokens(s: string): string[] {
  return normalizeSkill(s)
    .split(/[\s/-]+/)
    .filter((t) => t && !STOP.has(t))
    .map((t) => singular(ALIASES[t] ?? t));
}

/** "apis" → "api", "websockets" → "websocket"; leaves short tokens ("aws") and "-ss" words alone. */
function singular(t: string): string {
  return t.length > 3 && t.endsWith("s") && !t.endsWith("ss") ? t.slice(0, -1) : t;
}

function variants(s: string): string[] {
  const inner = [...s.matchAll(/\(([^)]+)\)/g)].map((m) => normalizeSkill(m[1]!));
  return [normalizeSkill(s), ...inner];
}

/** Does predicted skill `pred` correspond to ground-truth skill `gt`? */
export function skillsEquivalent(gt: string, pred: string): boolean {
  const g = normalizeSkill(gt);
  for (const p of variants(pred)) {
    if (p === g) return true;
    if (SATISFIES[g]?.includes(p)) return true;
  }
  // Distinct technologies that share a token must never match by containment.
  if (DISTINCT.some(([a, b]) => (g === a && normalizeSkill(pred).includes(b)) || (g.includes(b) && normalizeSkill(pred) === a))) return false;
  // Token containment, e.g. "REST API development" ⊇ "REST APIs", "Mobile UI development" ⊇ "Mobile development".
  const gt_ = new Set(tokens(gt));
  const pt = new Set(tokens(pred));
  if (gt_.size === 0 || pt.size === 0) return false;
  const subset = (a: Set<string>, b: Set<string>) => [...a].every((t) => b.has(t));
  return subset(gt_, pt) || (pt.size >= 2 && subset(pt, gt_));
}

export function safeDivide(n: number, d: number): number | null {
  return d === 0 ? null : n / d;
}

export function prf(tp: number, fp: number, fn: number): { precision: number | null; recall: number | null; f1: number | null } {
  const precision = safeDivide(tp, tp + fp);
  const recall = safeDivide(tp, tp + fn);
  // Both sets empty → perfect agreement on "nothing to match".
  if (tp + fp + fn === 0) return { precision: 1, recall: 1, f1: 1 };
  const f1 = precision === null || recall === null || precision + recall === 0 ? (tp === 0 ? 0 : null) : (2 * precision * recall) / (precision + recall);
  return { precision, recall, f1 };
}

/**
 * Greedy one-to-one matching. Predictions equivalent to an ambiguous ground-truth
 * skill are ignored (neither TP nor FP); ambiguous skills never count as FN.
 */
export function scoreSkills(predicted: string[], truth: string[], ambiguous: string[] = []): SkillScores {
  const remaining = [...new Set(predicted.map((p) => p.trim()).filter(Boolean))];
  let tp = 0;
  const falseNegatives: string[] = [];
  for (const g of truth) {
    const i = remaining.findIndex((p) => skillsEquivalent(g, p));
    if (i >= 0) {
      tp++;
      remaining.splice(i, 1);
    } else falseNegatives.push(g);
  }
  const falsePositives = remaining.filter((p) => !ambiguous.some((a) => skillsEquivalent(a, p)));
  return { tp, fp: falsePositives.length, fn: falseNegatives.length, ...prf(tp, falsePositives.length, falseNegatives.length), false_positives: falsePositives, false_negatives: falseNegatives };
}

/** Micro-average across runs (sums TP/FP/FN). */
export function microAverage(scores: SkillScores[]): { precision: number | null; recall: number | null; f1: number | null } {
  const t = scores.reduce((a, s) => ({ tp: a.tp + s.tp, fp: a.fp + s.fp, fn: a.fn + s.fn }), { tp: 0, fp: 0, fn: 0 });
  if (scores.length === 0) return { precision: null, recall: null, f1: null };
  return prf(t.tp, t.fp, t.fn);
}

/** Macro-average F1 (mean of per-case F1, ignoring nulls). */
export function macroF1(scores: SkillScores[]): number | null {
  const vals = scores.map((s) => s.f1).filter((v): v is number => v !== null);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
