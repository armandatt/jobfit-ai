# ResumeFit AI: Evaluation Framework (Milestone 4)

A reproducible framework for measuring how prompt engineering (RQ1) and model choice (RQ2) affect resume-analysis quality.

## Research questions
- **RQ1:** How do the prompt versions compare? `v0` is the baseline, `v1` adds a role and the rubric, and `v2` (production) adds few-shot examples, anti-fabrication rules and structured output.
- **RQ2:** How do Gemini and GPT compare on the same task, cases and prompts?

## Quick start
```bash
npm run evaluate:validate                                  # check the dataset (no API calls)
npm run evaluate -- --preset smoke                         # 6 calls: integration check
npm run evaluate -- --preset prompt-comparison --yes       # RQ1: Gemini V0/V1/V2 × 25 cases = 75 calls
npm run evaluate -- --preset consistency --yes             # Gemini V2 × 5 cases × 3 repeats = 15 calls
npm run evaluate -- --preset model-comparison --yes        # RQ2: + GPT (needs OPENAI_API_KEY) = 150 calls
npm run evaluate:report -- latest                          # rebuild report (e.g. after human review)
npm run evaluate:list
```
Custom runs: `npm run evaluate -- --models gemini,openai --prompts v2 --cases TC001,TC021 --repeats 3 --concurrency 2 --retries 1 --name my-run`.
Add `--dry-run` to print the plan without calling any API. Runs of more than 10 calls require `--yes`.
An interrupted experiment can be continued with `--resume <experiment-id>` using the same options. Completed calls are skipped.

Keys are read from `.env` / `.env.local`: `GEMINI_API_KEY` (required), and optionally `GEMINI_MODEL`, `GEMINI_THINKING_LEVEL`, `OPENAI_API_KEY`, `OPENAI_MODEL`. A provider without a key is **skipped**, and the skip is recorded in the manifest.

## Pipeline per call
The framework reuses the production code: `normalizeText → anonymize → getPrompt(version) → provider (Gemini/OpenAI) → classify → metrics`.
Each record is the **first raw response**. The production corrective retry is deliberately not applied, so prompt versions are compared without that safety net. `first_pass_accepted` reports whether production would have accepted the response without a retry.
Transient provider failures (timeouts, 429/5xx) are retried, controlled by `--retries`. Invalid output is never retried, because it is what the experiment measures.

## Dataset: `datasets/synthetic-cases.json`
25 fictional resume/JD pairs that cover the 25 required scenarios. There are no names, emails, phone numbers or profile URLs (validated automatically).

| Field | Meaning |
|---|---|
| `required_skills` / `preferred_skills` | Taken from the JD as written. |
| `matched_skills` | JD skills the resume explicitly names or clearly demonstrates. A skills-list entry counts. |
| `missing_skills` | JD skills minus matched minus ambiguous (checked automatically). |
| `ambiguous_skills` | Plausible inferences the annotator could not settle, e.g. "Made a website" → HTML, or React Native → React. They are **excluded** from precision, recall and missing-skill scoring. |
| `expected_evidence` | Verbatim resume snippets (checked automatically). |
| `unsupported_claims` | Terms a rewritten bullet must not introduce unless its own original contains them. Judged per bullet. |
| `reference_score_range` | Human judgement of a reasonable score under the provisional rubric. This is an evaluation label, not a hiring outcome. |

**Provenance (read before reporting results):** the cases and their ground truth were hand-written by an AI coding assistant in one pass. The dataset is therefore marked `draft-pending-human-verification`, and every report repeats that warning. Before results are quoted, **at least one team member should independently check each case's ground truth**. After corrections, bump `version` and set `review_status` to `verified`; the dataset hash in each manifest shows which version a result used.

Annotation assumptions and ambiguous cases: TC003 (Flask endpoints ≈ REST), TC010 (skills listed without evidence), TC012 (vague descriptions), TC014 (repeated keywords), TC015 (probability ≈ statistics), TC016 (C ≠ Java), TC018 (Java ≠ JavaScript, React Native vs React, NoSQL ≠ SQL) and TC024 (Angular ≠ React). See each case's `notes` field.

## Metrics
| Metric | Definition |
|---|---|
| JSON validity | Parsed **and** passed the production Zod schema ÷ responses × 100. Failed API calls are excluded and reported separately. `required_fields_present` is also logged. |
| Skill precision / recall / F1 | Predicted matched skills against ground-truth matched skills. One-to-one matching uses explicit aliases (Node.js = NodeJS), "satisfies" relations (PostgreSQL satisfies SQL; GitHub Actions satisfies CI/CD) and token containment, while keeping Java ≠ JavaScript, React ≠ React Native and SQL ≠ NoSQL. Zero denominators return null, and two empty sets score 1. Micro (pooled) and macro (per-case mean) are both reported, plus per-case CSV. |
| Missing-skill F1 | Same method applied to missing skills. |
| Fabrication | Every rewritten bullet is checked for: an original not quoted from the resume, new numbers, technologies outside the bullet's context, inflated responsibility verbs ("helped" → "led"), and the dataset's `unsupported_claims` terms. Flagged bullets go to `review-queue.md` and `review.json`. **Only human verdicts count as confirmed fabrication.** The report shows total, supported, flagged, confirmed, uncertain and unreviewed bullets, and the confirmed rate stays "pending" until every flag is reviewed. |
| Score consistency | Repeated identical calls: mean, sample SD, min, max and range per model × prompt × case. |
| Scoring alignment | Absolute error from the reference midpoint, MAE, % within range, and mean signed error (positive means the model scores higher than the reference). |
| Latency / tokens / cost | Wall-clock latency (mean/median/p95); token counts exactly as the provider reports them (null when not reported); cost **only** if verified prices are added to `evaluation/pricing.json` (otherwise "unavailable"). |

## Outputs: `results/<timestamp>-<name>/`
| File | Contents |
|---|---|
| `manifest.json` | Reproducibility record: dataset version and sha256, prompt ids and system-prompt sha256, model ids and generation config, rubric version and maxima, repeats, concurrency, retries, git commit (+ dirty flag), Node version, skipped providers. |
| `runs.jsonl` | One line per call, appended as it completes (partial runs survive). Holds ids, scores, skills, flag **terms**, tokens, latency and error codes. **No resume or JD text.** |
| `flagged-bullets.jsonl` | Original and rewritten text for **flagged bullets only**, for human review. All of it is synthetic-dataset text. |
| `review.json` | Human verdicts (`fabricated` / `supported` / `uncertain`); existing verdicts are never overwritten. |
| `results.csv`, `case-results.csv`, `summary.json` | Per-run, per-case and aggregate metrics. |
| `report.md` | Prompt comparison, model comparison, case table, fabrication, consistency, latency, charts. |
| `charts/*.svg` | Generated from real runs only. They are omitted (and the report says "pending") when no valid data exists. |

Experiment directories are never overwritten. Every run gets a new timestamped id.

## Provider differences (RQ2)
- **Gemini:** native `responseJsonSchema` (schema-enforced), temperature 0.2, thinking level `LOW` by default, transient 429/5xx retries inside the client.
- **OpenAI:** Chat Completions with `response_format: json_schema` and `strict: false` (strict mode rejects some keywords in our schema), temperature 0.2 unless the model doesn't support it (o-series, gpt-5*). Zod validates both providers' output identically.
- The prompts, cases and schema are identical. Decoding and structured-output enforcement are **not**, so the comparison is of each provider as configured, not of perfectly equivalent conditions.

## Known limitations
- The ground truth is unverified (see Provenance), and the reference score ranges are subjective.
- Skill matching uses rules. Unusual phrasings can be miscounted, so check `false_positives` / `false_negatives` in `runs.jsonl`.
- Fabrication heuristics miss unsupported adjectives and outcomes ("high-performance", "real-time"). This is why human review is required.
- With 25 cases and single runs, differences of a few points may be noise. Run the consistency preset before drawing conclusions.
- Provider latency varies heavily with load (we measured 14–59 s for the same request size).
- No verified pricing is bundled, so cost is "unavailable" until you add it.
