export interface ScoreStats {
  n: number;
  mean: number | null;
  /** Sample standard deviation (n − 1); null when n < 2. */
  sd: number | null;
  min: number | null;
  max: number | null;
  range: number | null;
}

export function scoreStats(values: number[]): ScoreStats {
  const n = values.length;
  if (n === 0) return { n, mean: null, sd: null, min: null, max: null, range: null };
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = n < 2 ? null : Math.sqrt(values.reduce((a, v) => a + (v - mean) ** 2, 0) / (n - 1));
  const min = Math.min(...values);
  const max = Math.max(...values);
  return { n, mean, sd, min, max, range: max - min };
}

export interface ConsistencyRow extends ScoreStats {
  model: string;
  prompt_version: string;
  test_case_id: string;
  scores: number[];
}

/** Groups repeated runs (same model, prompt and case) and summarizes predicted scores. Only groups with ≥ 2 valid scores. */
export function consistencyByGroup(
  records: { model: string; prompt_version: string; test_case_id: string; predicted_score: number | null }[],
): ConsistencyRow[] {
  const groups = new Map<string, { model: string; prompt_version: string; test_case_id: string; scores: number[] }>();
  for (const r of records) {
    if (r.predicted_score === null) continue;
    const k = `${r.model}|${r.prompt_version}|${r.test_case_id}`;
    const g = groups.get(k) ?? { model: r.model, prompt_version: r.prompt_version, test_case_id: r.test_case_id, scores: [] };
    g.scores.push(r.predicted_score);
    groups.set(k, g);
  }
  return [...groups.values()].filter((g) => g.scores.length >= 2).map((g) => ({ ...g, ...scoreStats(g.scores) }));
}
