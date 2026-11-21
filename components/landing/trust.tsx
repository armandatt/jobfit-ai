import { ArrowRight, EyeOff, ShieldCheck } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";

export function Trust() {
  return (
    <section id="privacy" className="scroll-mt-16">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-border bg-surface p-6 sm:p-8">
            <ShieldCheck className="h-5 w-5 text-good" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold tracking-tight">No fabrication, by design</h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-fg-muted">
              <li>A skill counts as matched only when the resume supports it.</li>
              <li>Rewrites keep your facts. Any new number or technology is rejected automatically.</li>
              <li>The score measures how well your resume fits the job, not your chance of being hired.</li>
            </ul>
            <p className="mt-4 text-xs text-fg-subtle">
              These checks are automated heuristics. Always review suggestions before using them.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-surface p-6 sm:p-8">
            <EyeOff className="h-5 w-5 text-accent" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold tracking-tight">Privacy first</h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-fg-muted">
              <li>Names, emails, phone numbers and profile links are removed before the AI sees your resume.</li>
              <li>Files are processed in memory and never stored. No account, no database.</li>
              <li>Results live only in this browser tab and disappear when you refresh.</li>
            </ul>
            <p className="mt-4 text-xs text-fg-subtle">Redaction is automatic and may miss unusual formats.</p>
          </div>
        </div>
        <div className="mt-12 flex flex-col items-start justify-between gap-4 rounded-xl border border-border bg-surface-2 p-6 sm:flex-row sm:items-center sm:p-8">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Ready to check a role?</h2>
            <p className="mt-1 text-sm text-fg-muted">Have your resume and the job description ready.</p>
          </div>
          <ButtonLink href="/analyze" className="w-full sm:w-auto">
            Analyze My Resume <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
