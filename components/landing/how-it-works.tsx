import { FileUp, ClipboardList, BarChart3 } from "lucide-react";

const STEPS = [
  { icon: FileUp, title: "Add your resume", body: "Upload a PDF or DOCX (up to 5 MB), or paste the text. Contact details are removed before analysis." },
  { icon: ClipboardList, title: "Paste the job description", body: "Include the requirements and responsibilities so required and preferred skills can be told apart." },
  { icon: BarChart3, title: "Review your analysis", body: "See a score from five rubric criteria, matched and missing skills, and rewritten bullets that keep your facts." },
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-16 border-b border-border">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 md:py-20">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">How it works</h2>
        <p className="mt-2 text-fg-muted">Three steps. Usually under a minute.</p>
        <ol className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} className="rounded-xl border border-border bg-surface p-6">
              <div className="flex items-center justify-between">
                <s.icon className="h-5 w-5 text-accent" aria-hidden="true" />
                <span className="font-mono text-xs text-fg-subtle">0{i + 1}</span>
              </div>
              <h3 className="mt-6 font-semibold tracking-tight">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-fg-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
