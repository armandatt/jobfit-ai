# ResumeFit AI — Analysis Engine (Milestone 1)

Prompt-engineered resume ↔ job-description analysis for the SCSE4041 Prompt Engineering mini-project (Bennett University). Backend engine only; no UI yet.

**Pipeline (single Gemini call):** input validation → PII anonymization → prompt (v0/v1/v2) → Gemini structured JSON → Zod validation → score + anti-fabrication checks (one corrective retry) → 5-key JSON.

## Setup
```bash
npm install
cp .env.example .env.local   # set GEMINI_API_KEY
npm run dev
```

## API
`POST /api/analyze`
```json
{ "resumeText": "...", "jobDescription": "...", "promptVersion": "v2" }
```
Returns `{ success, data: { matched_skills, missing_skills, rewritten_bullets, match_score, reasons }, metadata }`.

## Checks
```bash
npm run typecheck
npm test        # mocked Gemini, no API calls
```

## Layout
- `lib/prompts/` — versioned prompts (`v0` baseline, `v1` role+rubric, `v2` default: few-shot + anti-fabrication)
- `lib/scoring/rubric.ts` — **provisional** rubric weights (40/25/15/15/5), pending faculty approval
- `lib/preprocessing/` — normalization + PII anonymization
- `lib/validation/` — Zod schemas, grounding (anti-fabrication) heuristics
- `lib/ai/` — Gemini client + orchestrator
- `evaluation/fixtures/` — synthetic test data

Grounding checks are heuristics (new numbers, new tech terms, inflated verbs, unquoted evidence). They catch obvious fabrication; they do not guarantee factual correctness.
