/**
 * Heuristic anti-fabrication checks. These catch OBVIOUS problems (new numbers,
 * new technologies, inflated verbs, quotes not in the resume). String matching
 * cannot guarantee factual correctness — it is a safety net, not proof.
 */
import { canonical } from "@/lib/preprocessing/normalize";
import { TECH_TERMS } from "@/lib/preprocessing/tech-terms";
import type { ModelAnalysis } from "./analysis.schema";

const INFLATED_VERBS = [
  "led", "lead", "spearheaded", "headed", "managed", "owned", "architected", "directed", "pioneered",
  "championed", "orchestrated", "mentored",
];

const STOPWORDS = new Set(["a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "by", "at", "from", "as", "is", "was", "using"]);

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsTerm(canonText: string, term: string): boolean {
  return new RegExp(`(?<![a-z0-9+#])${escapeRe(term)}(?![a-z0-9+#])`).test(canonText);
}

function tokens(s: string): string[] {
  return canonical(s)
    .split(" ")
    .filter((t) => t && !STOPWORDS.has(t));
}

/** Share of the quote's tokens found in the source (order-insensitive, tolerant of PDF noise). */
export function tokenCoverage(quote: string, source: string): number {
  const q = tokens(quote);
  if (q.length === 0) return 0;
  const src = new Set(tokens(source));
  return q.filter((t) => src.has(t)).length / q.length;
}

function isQuotedFrom(quote: string, resumeCanon: string, resumeRaw: string): boolean {
  const qc = canonical(quote);
  return resumeCanon.includes(qc) || tokenCoverage(quote, resumeRaw) >= 0.8;
}

function numbersIn(s: string): string[] {
  return (s.match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,/g, ""));
}

/** Text near the original bullet (same project/role block) — tech from there is allowed. */
function contextWindow(original: string, resumeCanon: string): string {
  const oc = canonical(original);
  const idx = resumeCanon.indexOf(oc);
  if (idx < 0) return oc;
  return resumeCanon.slice(Math.max(0, idx - 300), idx + oc.length + 100);
}

export type BulletFlagType = "original_not_in_resume" | "new_number" | "new_technology" | "inflated_responsibility";

export interface BulletFlag {
  type: BulletFlagType;
  /** The suspicious tokens (numbers, tech terms, verbs) — never resume text. */
  terms: string[];
  message: string;
}

/** Heuristic flags for one rewritten bullet. A flag means "review this", not "proven fabrication". */
export function checkBullet(original: string, rewritten: string, anonymizedResume: string): BulletFlag[] {
  const resumeCanon = canonical(anonymizedResume);
  if (!isQuotedFrom(original, resumeCanon, anonymizedResume)) {
    return [{ type: "original_not_in_resume", terms: [], message: '"original" is not copied from the resume.' }];
  }
  const flags: BulletFlag[] = [];
  const origCanon = canonical(original);
  const rewCanon = canonical(rewritten);

  const origNums = new Set(numbersIn(original));
  const newNums = numbersIn(rewritten).filter((x) => !origNums.has(x));
  if (newNums.length) {
    flags.push({ type: "new_number", terms: newNums, message: `introduces numbers not in the original (${newNums.join(", ")}).` });
  }

  const ctx = contextWindow(original, resumeCanon);
  const newTech = TECH_TERMS.filter((t) => containsTerm(rewCanon, t) && !containsTerm(ctx, t));
  if (newTech.length) {
    flags.push({ type: "new_technology", terms: newTech, message: `introduces technologies not supported by the source (${newTech.join(", ")}).` });
  }

  const inflated = INFLATED_VERBS.filter((v) => {
    if (!containsTerm(rewCanon, v)) return false;
    const stem = v.length > 4 ? v.slice(0, -2) : v; // "managed" ~ "manage"/"managing"
    return !new RegExp(`(?<![a-z])${escapeRe(stem)}`).test(origCanon);
  });
  if (inflated.length) {
    flags.push({ type: "inflated_responsibility", terms: inflated, message: `may exaggerate responsibility (${inflated.join(", ")}).` });
  }
  return flags;
}

export function checkGrounding(analysis: ModelAnalysis, anonymizedResume: string): string[] {
  const issues: string[] = [];
  const resumeCanon = canonical(anonymizedResume);

  for (const m of analysis.matched_skills) {
    if (!isQuotedFrom(m.evidence, resumeCanon, anonymizedResume)) {
      issues.push(`Matched skill "${m.skill}" has evidence that is not a quote from the resume.`);
    }
  }

  const matched = new Set(analysis.matched_skills.map((m) => canonical(m.skill)));
  for (const s of analysis.missing_skills) {
    if (matched.has(canonical(s.skill))) issues.push(`"${s.skill}" is listed as both matched and missing.`);
  }

  analysis.rewritten_bullets.forEach((b, i) => {
    for (const f of checkBullet(b.original, b.rewritten, anonymizedResume)) issues.push(`Bullet ${i + 1}: ${f.message}`);
  });

  return issues;
}
