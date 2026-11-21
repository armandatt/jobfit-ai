export function Problem() {
  return (
    <section className="border-b border-border">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-[1fr_1.4fr] md:py-20">
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl text-balance">
          Applying blind is the default. It shouldn&apos;t be.
        </h2>
        <div className="space-y-4 text-[15px] leading-relaxed text-fg-muted">
          <p>
            Students often send the same resume to every role without knowing which requirements it actually covers. Job
            descriptions mix must-have and nice-to-have skills, and generic resume advice doesn&apos;t say what&apos;s missing for
            <em> this</em> job.
          </p>
          <p>
            ResumeFit AI compares your resume with one specific job description. It shows which requirements your resume
            already supports, which ones it doesn&apos;t, and how each part of the score was reached.
          </p>
        </div>
      </div>
    </section>
  );
}
