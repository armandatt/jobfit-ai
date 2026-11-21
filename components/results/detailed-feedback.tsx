import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { CRITERION_KEYS, RUBRIC } from "@/lib/scoring/rubric";
import type { AnalysisResult } from "@/lib/validation/analysis.schema";

/** Full explanations, ordered by points not earned, so the biggest gaps come first. */
export function DetailedFeedback({ reasons, missingRequired }: { reasons: AnalysisResult["reasons"]; missingRequired: string[] }) {
  const ordered = [...CRITERION_KEYS].sort((a, b) => reasons[b].maximum - reasons[b].score - (reasons[a].maximum - reasons[a].score));
  return (
    <Card aria-labelledby="feedback-title">
      <CardHeader id="feedback-title" title="Detailed feedback" description="Why you got this score. Criteria with the most room to improve are listed first." />
      <CardBody>
        {missingRequired.length > 0 && (
          <div className="mb-6 rounded-lg border border-bad/20 bg-bad-soft p-4 text-sm">
            <p className="font-medium text-bad">Gaps to address first</p>
            <p className="mt-1 text-fg-muted">
              The job lists these as required and your resume doesn&apos;t show them yet: {missingRequired.join(", ")}. If you have
              this experience, describe it in your resume. If you don&apos;t, it&apos;s a learning opportunity.
            </p>
          </div>
        )}
        <dl className="divide-y divide-border">
          {ordered.map((k) => {
            const c = reasons[k];
            const lost = c.maximum - c.score;
            return (
              <div key={k} className="grid gap-1 py-4 first:pt-0 last:pb-0 sm:grid-cols-[14rem_1fr] sm:gap-6">
                <dt>
                  <span className="block text-sm font-medium">{RUBRIC[k].label}</span>
                  <span className="text-xs tabular-nums text-fg-subtle">
                    {c.score}/{c.maximum}
                    {lost > 0 ? ` · ${lost} pts to gain` : " · full marks"}
                  </span>
                </dt>
                <dd className="text-sm leading-relaxed text-fg-muted">{c.reason}</dd>
              </div>
            );
          })}
        </dl>
      </CardBody>
    </Card>
  );
}
