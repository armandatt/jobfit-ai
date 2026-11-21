import { Logo } from "./logo";

export function SiteFooter() {
  return (
    <footer className="no-print border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-fg-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2 text-fg-muted">
          <Logo className="h-5 w-5" />
          <span className="font-medium">ResumeFit AI</span>
        </div>
        <p>SCSE4041 Prompt Engineering mini-project · Bennett University</p>
        <p>Scores measure resume-to-JD alignment, not hiring outcomes.</p>
      </div>
    </footer>
  );
}
