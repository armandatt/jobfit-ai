/**
 * Heuristic anti-fabrication checks. These catch OBVIOUS problems (new numbers,
 * new technologies, inflated verbs, quotes not in the resume). String matching
 * cannot guarantee factual correctness — it is a safety net, not proof.
 */
import { canonical } from "@/lib/preprocessing/normalize";
import type { ModelAnalysis } from "./analysis.schema";

const TECH_TERMS = [
  "javascript", "typescript", "python", "java", "c++", "c#", "kotlin", "swift", "rust", "golang", "ruby", "php",
  "scala", "dart", "matlab", "html", "css", "sass", "tailwind", "bootstrap", "react", "react native", "next.js",
  "nextjs", "angular", "vue", "svelte", "redux", "node.js", "nodejs", "express.js", "expressjs", "nestjs",
  "django", "flask", "fastapi", "spring", "spring boot", ".net", "asp.net", "laravel", "rails", "flutter",
  "graphql", "rest", "grpc", "websocket", "websockets", "sql", "mysql", "postgresql", "postgres", "sqlite",
  "mongodb", "redis", "firebase", "supabase", "dynamodb", "cassandra", "elasticsearch", "kafka", "rabbitmq",
  "docker", "kubernetes", "k8s", "terraform", "ansible", "jenkins", "github actions", "gitlab ci", "ci/cd",
  "aws", "azure", "gcp", "google cloud", "heroku", "vercel", "netlify", "linux", "git", "jest", "mocha",
  "cypress", "playwright", "selenium", "pytest", "junit", "tensorflow", "pytorch", "keras", "scikit-learn",
  "sklearn", "pandas", "numpy", "opencv", "hadoop", "spark", "tableau", "power bi", "figma", "llm", "openai",
  "gemini", "langchain", "nlp", "machine learning", "deep learning", "microservices", "oauth", "jwt",
];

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
    const n = i + 1;
    if (!isQuotedFrom(b.original, resumeCanon, anonymizedResume)) {
      issues.push(`Bullet ${n}: "original" is not copied from the resume.`);
      return;
    }
    const origCanon = canonical(b.original);
    const rewCanon = canonical(b.rewritten);

    const origNums = new Set(numbersIn(b.original));
    const newNums = numbersIn(b.rewritten).filter((x) => !origNums.has(x));
    if (newNums.length) issues.push(`Bullet ${n}: introduces numbers not in the original (${newNums.join(", ")}).`);

    const ctx = contextWindow(b.original, resumeCanon);
    const newTech = TECH_TERMS.filter((t) => containsTerm(rewCanon, t) && !containsTerm(ctx, t));
    if (newTech.length) issues.push(`Bullet ${n}: introduces technologies not supported by the source (${newTech.join(", ")}).`);

    const inflated = INFLATED_VERBS.filter((v) => {
      if (!containsTerm(rewCanon, v)) return false;
      const stem = v.length > 4 ? v.slice(0, -2) : v; // "managed" ~ "manage"/"managing"
      return !new RegExp(`(?<![a-z])${escapeRe(stem)}`).test(origCanon);
    });
    if (inflated.length) issues.push(`Bullet ${n}: may exaggerate responsibility (${inflated.join(", ")}).`);
  });

  return issues;
}
