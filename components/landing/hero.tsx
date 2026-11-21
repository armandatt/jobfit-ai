import { ArrowRight } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { RUBRIC, CRITERION_KEYS } from "@/lib/scoring/rubric";

/** Static, clearly-labelled illustration of the result layout (not a real analysis). */
function PreviewCard() {
  const sample = [0.8, 0.64, 0.87, 0.6, 0.6];
  return (
    <div aria-hidden="true" className="relative rounded-2xl border border-border bg-surface p-5 shadow-[0_1px_0_0_var(--border),0_24px_48px_-24px_rgba(0,0,0,0.18)] sm:p-6">
      <div className="mb-5 flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wider text-fg-subtle">Result layout preview</span>
        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] text-fg-subtle">Illustration</span>
      </div>
      <div className="flex items-center gap-5">
        <div className="relative h-24 w-24 shrink-0">
          <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
            <circle cx="50" cy="50" r="42" className="stroke-surface-2" strokeWidth="9" fill="none" />
            <circle cx="50" cy="50" r="42" className="stroke-accent" strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray={`${0.72 * 264} 264`} />
          </svg>
          <span className="absolute inset-0 grid place-items-center text-xl font-semibold tabular-nums text-fg-subtle">—</span>
        </div>
        <div className="min-w-0 flex-1 space-y-2.5">
          {CRITERION_KEYS.map((k, i) => (
            <div key={k}>
              <div className="mb-1 flex justify-between text-[11px] text-fg-subtle">
                <span className="truncate">{RUBRIC[k].label}</span>
                <span className="tabular-nums">/{RUBRIC[k].maximum}</span>
              </div>
              <div className="h-1.5 rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-fg/25" style={{ width: `${sample[i]! * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="mt-5 flex flex-wrap gap-1.5 border-t border-border pt-4">
        {["Matched skill", "Matched skill", "Missing skill"].map((s, i) => (
          <span
            key={i}
            className={
              i < 2
                ? "rounded-md border border-good/25 bg-good-soft px-2 py-0.5 text-xs text-good"
                : "rounded-md border border-warn/30 bg-warn-soft px-2 py-0.5 text-xs text-warn"
            }
          >
            {s}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Hero() {
  return (
    <section className="border-b border-border">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-[1.1fr_1fr]">
        <div className="animate-fade-up">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs text-fg-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Rubric-based · Grounded in your resume
          </p>
          <h1 className="text-[2.5rem] leading-[1.05] font-semibold tracking-[-0.03em] text-balance sm:text-6xl">
            Your Resume. Their Requirements. One Clear Match.
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-fg-muted text-pretty">
            Understand how well your resume aligns with a job description. Discover skill gaps, improve your resume bullets and get
            transparent AI-powered feedback.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/analyze" size="lg" className="w-full sm:w-auto">
              Analyze My Resume
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </ButtonLink>
            <ButtonLink href="/#how-it-works" size="lg" variant="secondary" className="w-full sm:w-auto">
              How It Works
            </ButtonLink>
          </div>
          <p className="mt-5 text-sm text-fg-subtle">No sign-up. PDF, DOCX or pasted text.</p>
        </div>
        <PreviewCard />
      </div>
    </section>
  );
}
