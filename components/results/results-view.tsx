"use client";

import { FileSearch, Info } from "lucide-react";
import { useRouter } from "next/navigation";
import { useAnalysis } from "@/components/providers/analysis-provider";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { CopyButton } from "./copy-button";
import { DetailedFeedback } from "./detailed-feedback";
import { MatchScoreCard } from "./match-score-card";
import { ResultsHeader } from "./results-header";
import { RewrittenBulletCard } from "./rewritten-bullet-card";
import { ScoreBreakdown } from "./score-breakdown";
import { SkillAnalysis } from "./skill-analysis";

export function ResultsView() {
  const { analysis, reset } = useAnalysis();
  const router = useRouter();

  if (!analysis) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
        <FileSearch className="h-8 w-8 text-fg-subtle" aria-hidden="true" />
        <h1 className="mt-4 text-xl font-semibold tracking-tight">No analysis to show</h1>
        <p className="mt-2 text-sm text-fg-muted">
          Results are kept only in this tab and are cleared when the page reloads, so your resume data is never stored.
        </p>
        <ButtonLink href="/analyze" className="mt-6">
          Start an analysis
        </ButtonLink>
      </div>
    );
  }

  const { data, metadata } = analysis.response;
  const bulletsText = data.rewritten_bullets.map((b) => `• ${b}`).join("\n");

  return (
    <div className="mx-auto max-w-6xl animate-fade-up space-y-6 px-4 py-10 sm:px-6 sm:py-14">
      <ResultsHeader
        response={analysis.response}
        sourceLabel={analysis.sourceLabel}
        onNewAnalysis={() => {
          reset();
          router.push("/analyze");
        }}
      />

      {metadata.warnings.length > 0 && (
        <div role="status" className="flex items-start gap-3 rounded-xl border border-border bg-surface-2 p-4 text-sm text-fg-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <ul className="space-y-1">
            {metadata.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
        <MatchScoreCard score={data.match_score} />
        <ScoreBreakdown reasons={data.reasons} />
      </div>

      <SkillAnalysis
        matched={data.matched_skills}
        missing={data.missing_skills}
        missingRequired={metadata.missingRequired}
        missingPreferred={metadata.missingPreferred}
      />

      <Card aria-labelledby="bullets-title">
        <CardHeader
          id="bullets-title"
          title="Improved resume bullets"
          description="Rewritten from your own bullets: clearer verbs and focus, same facts. Check each one before using it."
          action={data.rewritten_bullets.length > 0 ? <CopyButton text={bulletsText} label="Copy all" copiedLabel="All copied" /> : undefined}
        />
        <CardBody>
          {data.rewritten_bullets.length ? (
            <ol className="space-y-3">
              {data.rewritten_bullets.map((b, i) => (
                <RewrittenBulletCard key={i} index={i} text={b} />
              ))}
            </ol>
          ) : (
            <p className="text-sm text-fg-subtle">Your resume didn&apos;t have enough bullet points to rewrite.</p>
          )}
        </CardBody>
      </Card>

      <DetailedFeedback reasons={data.reasons} missingRequired={metadata.missingRequired} />

      <p className="pt-2 text-center text-xs text-fg-subtle">
        AI-generated analysis, checked automatically for unsupported claims. Review before you rely on it.
      </p>
    </div>
  );
}
