/**
 * Score alignment against HUMAN-DEFINED reference ranges (evaluation labels, not hiring outcomes).
 */
export interface Range {
  minimum: number;
  maximum: number;
}

export const midpoint = (r: Range) => (r.minimum + r.maximum) / 2;

export function scoreAlignment(predicted: number, range: Range) {
  return {
    abs_error_from_midpoint: Math.abs(predicted - midpoint(range)),
    within_range: predicted >= range.minimum && predicted <= range.maximum,
    /** 0 when inside the range, otherwise distance to the nearest bound. */
    distance_outside_range: predicted < range.minimum ? range.minimum - predicted : predicted > range.maximum ? predicted - range.maximum : 0,
  };
}

export function aggregateAlignment(pairs: { predicted: number; range: Range }[]) {
  if (pairs.length === 0) return { n: 0, mae: null, within_range_pct: null, mean_signed_error: null };
  const rows = pairs.map((p) => ({ ...scoreAlignment(p.predicted, p.range), signed: p.predicted - midpoint(p.range) }));
  return {
    n: rows.length,
    mae: rows.reduce((a, r) => a + r.abs_error_from_midpoint, 0) / rows.length,
    within_range_pct: (rows.filter((r) => r.within_range).length / rows.length) * 100,
    /** Positive = model scores higher than the reference on average. */
    mean_signed_error: rows.reduce((a, r) => a + r.signed, 0) / rows.length,
  };
}

/** Latency summary; only real measurements. */
export function latencyStats(values: number[]) {
  if (!values.length) return { n: 0, mean: null, median: null, p95: null };
  const s = [...values].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.ceil(p * s.length) - 1)]!;
  return { n: s.length, mean: s.reduce((a, b) => a + b, 0) / s.length, median: q(0.5), p95: q(0.95) };
}
