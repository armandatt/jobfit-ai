---
name: resumefit-ai-engine
description: Spec and working rules for the ResumeFit AI analysis engine (Bennett SCSE4041 Prompt Engineering mini-project). Use when building, changing or extending the resume/JD analysis backend, prompts (v0/v1/v2), scoring rubric, anonymization, anti-fabrication checks, Gemini/OpenAI integration or /api/analyze.
---

# ResumeFit AI — AI Engine (Milestone 1)

## Working style (team instruction)
- Build fast. Do NOT do heavy regression testing — test lightly / only what is needed, then move on.
- Backend engine first. No frontend UI in this milestone.

## Objective
Input: resume (extracted text) + job description (JD).
Output: matched skills, missing skills, 3–5 rewritten resume bullets, match score 0–100, transparent per-criterion reasons.
The system must NEVER invent skills, achievements, metrics, technologies, qualifications or experience.

## Stack
Next.js App Router · TypeScript (strict) · Gemini (primary, `@google/genai`) · OpenAI later for model comparison · Zod runtime validation · Gemini native structured JSON output.
Reuse existing infra; don't reinstall deps or rewrite working code.

## Pipeline (single Gemini call — no LangChain/LangGraph/RAG/vector DB/multi-agent)
Resume + JD → input validation → PII anonymization → prompt construction → Gemini structured generation → Zod validation → score consistency + grounding validation → final JSON.
Resume and JD go together in ONE request.

## Scoring rubric (PROVISIONAL — pending team/faculty approval; weights centralized in `lib/scoring/rubric.ts`)
| Key | Criterion | Max |
|---|---|---|
| technical_skill_alignment | Technical Skill Alignment | 40 |
| experience_project_relevance | Experience & Project Relevance | 25 |
| education_qualifications | Education & Qualifications | 15 |
| role_responsibility_alignment | Role Responsibility Alignment | 15 |
| additional_strengths | Additional Relevant Strengths | 5 |
Rules: integer 0..max per criterion; match_score = sum (backend computes it, never trusts the LLM total); no double-penalizing one gap across unrelated criteria; no points from assumptions; skills used in projects/experience count as evidence; distinguish required vs preferred JD skills.

## Public output contract (5 top-level keys, unchanged)
```json
{
  "matched_skills": [], "missing_skills": [], "rewritten_bullets": [], "match_score": 0,
  "reasons": {
    "technical_skill_alignment":     {"score": 0, "maximum": 40, "reason": "..."},
    "experience_project_relevance":  {"score": 0, "maximum": 25, "reason": "..."},
    "education_qualifications":      {"score": 0, "maximum": 15, "reason": "..."},
    "role_responsibility_alignment": {"score": 0, "maximum": 15, "reason": "..."},
    "additional_strengths":          {"score": 0, "maximum": 5,  "reason": "..."}
  }
}
```
Strict Zod schema validates the whole response.

## Prompts (version-controlled, `lib/prompts/`)
- v0: Milestone 1 baseline. v1: + role + rubric. v2 (DEFAULT): + rubric, few-shot, anti-fabrication, structured JSON.
Prompts must instruct the model to: analyze resume and JD independently first; match semantically, not by keyword only; separate explicit vs inferred skills; never mark unsupported skills matched; separate missing required vs preferred; rewrite existing bullets (clarity, action verbs, relevance) preserving factual meaning; never invent metrics/%/tech/achievements/responsibilities; never claim experience because the JD asks for it; score strictly by rubric; return only schema-valid JSON.
Few-shot: ≥1 correct skill-matching example + ≥1 grounded bullet-rewrite example (examples themselves must not add unsupported claims).

## Anti-fabrication
Rewritten bullets grounded in the original resume; no new numbers/tech unless in source; no exaggeration; missing info stays missing. Keep internal source-evidence references (not in public contract). Validate obvious unsupported numbers/tech (string matching is a heuristic, not a guarantee). Never silently drop a bad bullet — retry once with a correction instruction, else reject.

## PII
Before any model call: redact emails, phones, confidently-identified names, other direct identifiers (profile URLs, IDs). Preserve education, projects, skills, experience, certifications. Conservative. Never log or persist resume/JD text; never echo raw text in API responses.

## Gemini service
API key + model id from env; native structured JSON; Zod after generation; timeout; controlled errors; ONE retry on schema/consistency failure with correction prompt; never expose keys or raw provider errors. `.env.example` without secrets.

## API
`POST /api/analyze` body `{ resumeText, jobDescription, promptVersion? = "v2" }` →
`{ success: true, data: <5-key contract>, metadata: { model, promptVersion, ... } }`. Validate input, enforce size limits.

## Tests (synthetic data, mocked Gemini, no paid calls)
Cover: strong full-stack match; missing required skills; projects-but-no-internship; sparse resume; required+preferred JD; messy whitespace; PII anonymization; invalid/empty input; invalid model JSON; out-of-range scores; inconsistent total; bullets with unsupported metrics. Keep it light.

## Standards
Strict TS, separation of concerns, no giant files, no unnecessary abstractions, no hardcoded creds, no storing resumes, no fake accuracy claims.

## Evaluation (Milestone 4)
Lives in `evaluation/` (see its README). Reuse production prompts/providers/schemas; never change a prompt without a new version id.
Log ids/metrics only, never resume/JD text. Never fabricate results; only human-reviewed fabrication counts as confirmed.
Default Gemini model is `gemini-3.5-flash` (2.5 models are closed to new keys); thinking LOW; timeout 120 s.
