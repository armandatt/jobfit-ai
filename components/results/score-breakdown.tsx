import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ProgressBar } from "@/components/ui/progress-bar";
import { criterionTone } from "@/lib/client/score-category";
import { CRITERION_KEYS, RUBRIC } from "@/lib/scoring/rubric";
import type { AnalysisResult } from "@/lib/validation/analysis.schema";

/** Renders backend scores as-is; nothing is recalculated here. */
export function ScoreBreakdown({ reasons }: { reasons: AnalysisResult["reasons"] }) {
  return (
    <Card aria-labelledby="breakdown-title">
      <CardHeader id="breakdown-title" title="Scoring breakdown" description="Five rubric criteria, adding up to 100 points." />
      <CardBody className="space-y-5">
        {CRITERION_KEYS.map((k) => {
          const c = reasons[k];
          return (
            <div key={k} data-testid={`criterion-${k}`}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-medium">{RUBRIC[k].label}</h3>
                <span className="shrink-0 text-sm tabular-nums">
                  <span className="font-semibold">{c.score}</span>
                  <span className="text-fg-subtle"> / {c.maximum}</span>
                </span>
              </div>
              <ProgressBar value={c.score} max={c.maximum} label={`${RUBRIC[k].label}: ${c.score} of ${c.maximum}`} toneClass={criterionTone(c.score, c.maximum)} />
              <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-fg-muted">{c.reason}</p>
            </div>
          );
        })}
      </CardBody>
    </Card>
  );
}
