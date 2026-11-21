"use client";

import { Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { cn } from "@/lib/utils";

export const LOADER_STEPS = [
  "Extracting resume information",
  "Understanding job requirements",
  "Comparing technical skills",
  "Evaluating project relevance",
  "Improving resume bullets",
  "Preparing your analysis",
] as const;

const STEP_MS = 2600;

/**
 * Illustrative progress only: steps advance on a timer, not on backend events,
 * and stop on the last step until the response arrives. The upload bar is real.
 */
export function AnalysisLoader({ uploadProgress, onCancel }: { uploadProgress: number | null; onCancel: () => void }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, LOADER_STEPS.length - 1)), STEP_MS);
    return () => clearInterval(t);
  }, []);

  const uploading = uploadProgress !== null && uploadProgress < 1;

  return (
    <div className="mx-auto w-full max-w-md animate-fade-up rounded-2xl border border-border bg-surface p-6 sm:p-8">
      <h2 className="text-lg font-semibold tracking-tight">Analyzing your resume</h2>
      <p className="mt-1 text-sm text-fg-muted">This can take up to a minute, depending on AI service demand.</p>

      {uploadProgress !== null && (
        <div className="mt-6">
          <div className="mb-1.5 flex justify-between text-xs text-fg-muted">
            <span>{uploading ? "Uploading file" : "File uploaded"}</span>
            <span className="tabular-nums">{Math.round(uploadProgress * 100)}%</span>
          </div>
          <ProgressBar value={Math.round(uploadProgress * 100)} max={100} label="File upload progress" />
        </div>
      )}

      <ol className="mt-6 space-y-3" aria-label="Analysis steps">
        {LOADER_STEPS.map((label, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={label} className={cn("flex items-center gap-3 text-sm", i > step && "text-fg-subtle")}>
              <span
                className={cn(
                  "grid h-5 w-5 shrink-0 place-items-center rounded-full border",
                  done && "border-good bg-good text-bg",
                  active && "border-accent text-accent",
                  !done && !active && "border-border-strong",
                )}
                aria-hidden="true"
              >
                {done ? <Check className="h-3 w-3" /> : active ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
              </span>
              <span className={cn(active && "font-medium")}>{label}</span>
            </li>
          );
        })}
      </ol>
      <p className="sr-only" aria-live="polite">
        {LOADER_STEPS[step]}
      </p>

      <p className="mt-6 text-xs text-fg-subtle">Steps are indicative. The analysis runs as a single request.</p>
      <Button variant="ghost" size="sm" className="mt-3 -ml-3" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}
