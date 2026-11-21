import { Gauge, ListChecks, PenLine, Scale } from "lucide-react";
import { CRITERION_KEYS, RUBRIC } from "@/lib/scoring/rubric";

const FEATURES = [
  {
    icon: Gauge,
    title: "Match score with a breakdown",
    body: `A 0–100 score built from five criteria: ${CRITERION_KEYS.map((k) => `${RUBRIC[k].label.toLowerCase()} (${RUBRIC[k].maximum})`).join(", ")}.`,
  },
  { icon: ListChecks, title: "Matched and missing skills", body: "Skills found in both documents, and job requirements your resume doesn't yet show, with required and preferred kept apart." },
  { icon: PenLine, title: "Grounded bullet rewrites", body: "3–5 of your existing bullets rewritten with clearer verbs and focus. No new metrics, tools or achievements are added." },
  { icon: Scale, title: "A reason for every point", body: "Each criterion comes with a written explanation, so you can see why you got the score and what to work on." },
];

export function Features() {
  return (
    <section className="border-b border-border">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">What you get</h2>
        <div className="mt-10 grid gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="bg-surface p-6 sm:p-8">
              <f.icon className="h-5 w-5 text-fg-muted" aria-hidden="true" />
              <h3 className="mt-4 font-semibold tracking-tight">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">{f.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
