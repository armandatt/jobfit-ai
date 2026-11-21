/**
 * Conservative PII redaction applied BEFORE any external model call.
 * Removes direct identifiers; keeps education, projects, skills, experience, certifications.
 *
 * Known limits (heuristic, not guaranteed): names are only detected from the first
 * line or a "Name:" label; unlabelled street addresses, references' names and
 * uncommon ID formats may slip through.
 */
import { TECH_TERMS } from "./tech-terms";

export interface AnonymizeResult {
  text: string;
  /** Counts per category — never the values themselves. */
  redactions: Record<string, number>;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PROFILE_URL =
  /\b(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com|gitlab\.com|twitter\.com|x\.com|instagram\.com|facebook\.com|leetcode\.com|codeforces\.com|kaggle\.com)\/[^\s,;)]+/gi;
// Candidate phone runs: optional +, digits with separators. Filtered by digit count below.
const PHONE_CANDIDATE = /(?<![\w.])\+?\(?\d[\d\s().-]{7,}\d(?!\w|\.\d)/g; // allows a trailing full stop
const AADHAAR = /\b\d{4}[ -]\d{4}[ -]\d{4}\b/g;
const PAN = /\b[A-Z]{5}\d{4}[A-Z]\b/g;
const LABELLED_LINE =
  /^(\s*(?:address|addr|date of birth|dob|d\.o\.b|father'?s name|mother'?s name|gender|marital status|nationality|passport(?: no\.?| number)?|aadhaar(?: no\.?| number)?|pan(?: no\.?| number)?)\s*[:\-–]\s*)(.+)$/gim;
const NAME_LABEL = /^\s*(?:name|full name|candidate name)\s*[:\-–]\s*([A-Za-z][A-Za-z.' -]{1,60})$/im;
// "LinkedIn: aarav-test", "Mobile - 98765...", "Portfolio: aarav.dev" — value is a direct contact detail.
const CONTACT_LABEL_LINE =
  /^(\s*(?:linkedin|github|gitlab|portfolio|website|personal website|twitter|instagram|skype|phone|mobile|mob|cell|tel|telephone|contact|contact no\.?|email|e-mail)\s*[:\-–]\s*)(\S.*)$/gim;

// Words that mean the first line is a heading, not a name.
const NOT_NAME_WORDS = new Set(
  [
    "resume", "curriculum", "vitae", "cv", "profile", "summary", "objective", "education", "experience",
    "skills", "projects", "contact", "engineer", "developer", "student", "intern", "software", "data",
    "full", "stack", "frontend", "backend", "web", "scientist", "analyst", "university", "college",
    "job", "description", "role", "company", "about", "technical", "bachelor", "master",
  ],
);

function count(r: Record<string, number>, key: string, n: number) {
  if (n > 0) r[key] = (r[key] ?? 0) + n;
}

function replaceAll(text: string, re: RegExp, token: string, r: Record<string, number>, key: string) {
  let n = 0;
  const out = text.replace(re, () => {
    n++;
    return token;
  });
  count(r, key, n);
  return out;
}

/** A name is only "confident" if it looks like 2–4 capitalised words with no digits/tech terms. */
function looksLikeName(line: string): boolean {
  const words = line.trim().split(/\s+/);
  if (words.length < 2 || words.length > 4) return false;
  const padded = ` ${words.join(" ").toLowerCase()} `;
  if (TECH_TERMS.some((t) => padded.includes(` ${t} `))) {
    return false; // "Spring Boot", "React Native" etc. are skills, not names
  }
  return words.every(
    (w) => /^[A-Z][a-zA-Z'.-]{0,24}$/.test(w) && !NOT_NAME_WORDS.has(w.toLowerCase().replace(/\.$/, "")),
  );
}

/** "AARAV" → ["AARAV", "Aarav"]; "Aarav" → ["Aarav", "AARAV"]. Never the lowercase form (avoids hitting ordinary words). */
function nameVariants(part: string): string[] {
  const title = part.charAt(0).toUpperCase() + part.slice(1).toLowerCase();
  return [...new Set([part, title, part.toUpperCase()])];
}

function detectName(text: string): string | null {
  const labelled = text.match(NAME_LABEL);
  if (labelled?.[1] && looksLikeName(labelled[1])) return labelled[1].trim();
  const firstLine = text.split("\n").find((l) => l.trim().length > 0)?.trim() ?? "";
  // First line may be "Jane Doe | jane@x.com | ..." — check only the first segment.
  const head = firstLine.split(/[|,•·–—]/)[0]?.trim() ?? "";
  return looksLikeName(head) ? head : null;
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export interface AnonymizeOptions {
  /** Name detection is for resumes. Off for JDs so company/team names are never redacted. */
  detectName?: boolean;
}

export function anonymize(input: string, { detectName: findName = true }: AnonymizeOptions = {}): AnonymizeResult {
  const redactions: Record<string, number> = {};
  let text = input;

  // Names first (before other tokens alter the first line).
  const name = findName ? detectName(text) : null;
  if (name) {
    const parts = name.split(/\s+/).filter((p) => p.replace(/\./g, "").length > 2);
    // Full name, then individual parts (case-aware, whole word) e.g. "Doe's portfolio".
    text = replaceAll(text, new RegExp(`\\b${escapeRe(name)}\\b`, "g"), "[NAME]", redactions, "name");
    for (const p of parts) {
      for (const v of nameVariants(p)) {
        text = replaceAll(text, new RegExp(`\\b${escapeRe(v)}\\b`, "g"), "[NAME]", redactions, "name");
      }
    }
  }

  let contacts = 0;
  text = text.replace(CONTACT_LABEL_LINE, (_m, label: string) => {
    contacts++;
    return `${label}[CONTACT]`;
  });
  count(redactions, "contact", contacts);

  text = replaceAll(text, EMAIL, "[EMAIL]", redactions, "email");
  text = replaceAll(text, PROFILE_URL, "[PROFILE_URL]", redactions, "profile_url");
  text = replaceAll(text, AADHAAR, "[ID_NUMBER]", redactions, "id_number");
  text = replaceAll(text, PAN, "[ID_NUMBER]", redactions, "id_number");

  let phones = 0;
  text = text.replace(PHONE_CANDIDATE, (m) => {
    const digits = m.replace(/\D/g, "");
    // Avoid year ranges like "2021 - 2024" and short numbers.
    if (digits.length < 10 || digits.length > 13) return m;
    if (/^\s*(19|20)\d{2}\s*[-–]\s*(19|20)\d{2}\s*$/.test(m)) return m;
    phones++;
    return "[PHONE]";
  });
  count(redactions, "phone", phones);

  let labelled = 0;
  text = text.replace(LABELLED_LINE, (_m, label: string) => {
    labelled++;
    return `${label}[REDACTED]`;
  });
  count(redactions, "personal_detail", labelled);

  return { text, redactions };
}
