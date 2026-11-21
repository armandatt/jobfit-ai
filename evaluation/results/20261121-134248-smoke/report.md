# Experiment report: smoke

- **Experiment ID:** `20261121-134248-smoke`
- **Created:** 2026-11-21T13:42:48.780Z
- **Dataset:** resumefit-synthetic v1.0.0 (sha256 `0bb78482bf6f…`, 2 cases, status: **draft-pending-human-verification**)
- **Models:** `gemini:gemini-3.5-flash`
- **Prompts:** v0 = `resumefit-v0-baseline` (sha256 `a4892333f4`), v1 = `resumefit-v1-role-rubric` (sha256 `bfe41620d6`), v2 = `resumefit-v2-fewshot-grounded` (sha256 `e7368fc98b`)
- **Rubric:** proposed-v1 (provisional, pending faculty approval)
- **Repeats:** 1 · **Jobs planned:** 6 · **Runs recorded:** 6
- **Git:** `0b39861f65` (uncommitted changes present)

> Ground truth and reference score ranges are human-defined evaluation labels for synthetic data, not hiring outcomes. Fabrication flags are automated heuristics; only human-reviewed verdicts count as confirmed fabrication.

> **Dataset not yet independently verified** (status: draft-pending-human-verification). Treat metrics as provisional until the team reviews the ground truth.

## A. Prompt comparison

### `gemini:gemini-3.5-flash`

| Metric | V0 | V1 | V2 |
|---|---|---|---|
| Runs (API success / total) | 2 / 2 | 2 / 2 | 2 / 2 |
| JSON validity | 100.0% | 100.0% | 100.0% |
| First-pass acceptance (no retry needed) | 50.0% | 100.0% | 100.0% |
| Skill precision (micro) | 0.917 | 1.000 | 0.917 |
| Skill recall (micro) | 1.000 | 1.000 | 1.000 |
| Skill F1 (micro) | 0.957 | 1.000 | 0.957 |
| Skill F1 (macro) | 0.971 | 1.000 | 0.971 |
| Missing-skill F1 (micro) | 1.000 | 1.000 | 1.000 |
| Bullets flagged for review | 1 / 6 (16.7%) | 0 / 6 (0.0%) | 0 / 8 (0.0%) |
| Confirmed fabrication (human-reviewed) | pending review (1 unreviewed) | 0.0% | 0.0% |
| Score MAE vs reference midpoint | 6.3 | 14.3 | 9.3 |
| Scores within reference range | 100.0% | 0.0% | 50.0% |
| Mean signed score error | 6.3 | 14.3 | 9.3 |
| Latency mean / median / p95 (s) | 43.5 / 28.1 / 58.9 | 15.3 / 13.7 / 17.0 | 49.9 / 48.9 / 50.9 |
| Tokens in / out (total) | 441 / 1381 | 1065 / 1359 | 2877 / 1394 |
| Estimated cost (USD) | unavailable (no verified pricing configured) | unavailable (no verified pricing configured) | unavailable (no verified pricing configured) |

## B. Model comparison

Pending: only one model was run in this experiment. Configure `OPENAI_API_KEY` and run `npm run evaluate -- --preset model-comparison`.

## C. Test-case results

| Case | Model | Prompt | Reference | Score | Skill F1 | Flagged bullets |
|---|---|---|---|---|---|---|
| TC001 | `gemini:gemini-3.5-flash` | V0 | 80–95 | 92 | 0.941 | 1 |
| TC001 | `gemini:gemini-3.5-flash` | V1 | 80–95 | 96 | 1.000 | 0 |
| TC001 | `gemini:gemini-3.5-flash` | V2 | 80–95 | 91 | 0.941 | 0 |
| TC021 | `gemini:gemini-3.5-flash` | V0 | 45–65 | 63 | 1.000 | 0 |
| TC021 | `gemini:gemini-3.5-flash` | V1 | 45–65 | 75 | 1.000 | 0 |
| TC021 | `gemini:gemini-3.5-flash` | V2 | 45–65 | 70 | 1.000 | 0 |

## D. Fabrication analysis

| Model | Prompt | Total bullets | Auto-supported | Flagged | Confirmed fabricated | Reviewed supported | Uncertain | Unreviewed |
|---|---|---|---|---|---|---|---|---|
| `gemini:gemini-3.5-flash` | V0 | 6 | 5 | 1 | 0 | 0 | 0 | 1 |
| `gemini:gemini-3.5-flash` | V1 | 6 | 6 | 0 | 0 | 0 | 0 | 0 |
| `gemini:gemini-3.5-flash` | V2 | 8 | 8 | 0 | 0 | 0 | 0 | 0 |

<details><summary>Flagged bullets (terms only)</summary>

| Review key | Heuristic flags | Ground-truth terms | Verdict |
|---|---|---|---|
| `TC001.v0.gemini_gemini-3.5-flash.r1#0` | inflated_responsibility(architected) | — | unreviewed |

</details>

To review: open `review-queue.md` in this folder, then set each verdict in `review.json` to `fabricated`, `supported` or `uncertain`, and re-run `npm run evaluate:report -- 20261121-134248-smoke`.

## E. Score consistency (repeated runs)

Pending: no test case was run more than once with valid output. Run `npm run evaluate -- --preset consistency`.

## F. Latency and usage

| Model | Prompt | Mean (s) | Median (s) | p95 (s) | Input tokens | Output tokens | Cost (USD) |
|---|---|---|---|---|---|---|---|
| `gemini:gemini-3.5-flash` | V0 | 43.5 | 28.1 | 58.9 | 441 | 1381 | unavailable |
| `gemini:gemini-3.5-flash` | V1 | 15.3 | 13.7 | 17.0 | 1065 | 1359 | unavailable |
| `gemini:gemini-3.5-flash` | V2 | 49.9 | 48.9 | 50.9 | 2877 | 1394 | unavailable |

Latency is wall-clock time per request, including any provider-side transient retries. Token counts are exactly as reported by the provider. Cost is shown only when verified pricing is configured in `evaluation/pricing.json`.

## Charts

![Skill F1 by prompt for gemini:gemini-3.5-flash](charts/skill-f1-by-prompt.svg)

![JSON validity by prompt for gemini:gemini-3.5-flash](charts/json-validity-by-prompt.svg)

![Fabrication flag rate by prompt for gemini:gemini-3.5-flash](charts/fabrication-flagged-by-prompt.svg)

