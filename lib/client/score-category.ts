export interface ScoreCategory {
  label: string;
  /** Tailwind classes for text and fill colour (tokens from globals.css). */
  text: string;
  fill: string;
  stroke: string;
}

/** Display bands from the Milestone 3 spec. Presentation only — never changes the score. */
export function scoreCategory(score: number): ScoreCategory {
  if (score <= 20) return { label: "Very low alignment", text: "text-bad", fill: "bg-bad", stroke: "stroke-bad" };
  if (score <= 40) return { label: "Low alignment", text: "text-bad", fill: "bg-bad", stroke: "stroke-bad" };
  if (score <= 60) return { label: "Moderate alignment", text: "text-warn", fill: "bg-warn", stroke: "stroke-warn" };
  if (score <= 80) return { label: "Good alignment", text: "text-good", fill: "bg-good", stroke: "stroke-good" };
  return { label: "Strong alignment", text: "text-good", fill: "bg-good", stroke: "stroke-good" };
}

/** Bar tone for a single criterion, by share of its maximum. */
export function criterionTone(score: number, max: number): string {
  const r = max > 0 ? score / max : 0;
  if (r >= 0.75) return "bg-good";
  if (r >= 0.45) return "bg-warn";
  return "bg-bad";
}
