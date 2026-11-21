"use client";

import { AlertCircle, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useAnalysis } from "@/components/providers/analysis-provider";
import { AnalyzeRequestError, submitAnalysis, type AnalyzeInput } from "@/lib/client/analyze-api";
import { validateJobDescription, validateResumeFile, validateResumeText } from "@/lib/client/validate-input";
import type { PromptVersion } from "@/lib/prompts/prompt-types";
import { AnalysisLoader } from "./analysis-loader";
import { AnalysisOptions } from "./analysis-options";
import { AnalyzeButton } from "./analyze-button";
import { JobDescriptionEditor } from "./job-description-editor";
import { ResumeUploader, type ResumeMode } from "./resume-uploader";

interface Errors {
  resume?: string | null;
  jd?: string | null;
  submit?: string | null;
}

export function AnalyzeWorkspace({ submit = submitAnalysis }: { submit?: typeof submitAnalysis }) {
  const router = useRouter();
  const { setAnalysis } = useAnalysis();

  const [mode, setMode] = useState<ResumeMode>("file");
  const [file, setFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [jd, setJd] = useState("");
  const [promptVersion, setPromptVersion] = useState<PromptVersion>("v2");
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const inFlight = useRef(false); // guards double-submit even before re-render
  const abortRef = useRef<AbortController | null>(null);

  function validate(): Errors {
    const resume = mode === "file" ? (file ? validateResumeFile(file) : "Upload your resume (PDF or DOCX).") : validateResumeText(resumeText);
    return { resume, jd: validateJobDescription(jd) };
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (inFlight.current) return;
    const v = validate();
    setErrors(v);
    if (v.resume || v.jd) return;

    inFlight.current = true;
    setLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    setUploadProgress(mode === "file" ? 0 : null);

    const input: AnalyzeInput =
      mode === "file"
        ? { kind: "file", file: file!, jobDescription: jd, promptVersion }
        : { kind: "text", resumeText, jobDescription: jd, promptVersion };

    try {
      const response = await submit(input, { onUploadProgress: setUploadProgress, signal: controller.signal });
      const sourceLabel = mode === "file" ? `${file!.name.split(".").pop()?.toUpperCase()} upload` : "Pasted text";
      setAnalysis({ response, sourceLabel, completedAt: Date.now() });
      router.push("/results");
    } catch (err) {
      const aborted = err instanceof AnalyzeRequestError && err.code === "ABORTED";
      setErrors({ submit: aborted ? null : err instanceof AnalyzeRequestError ? err.message : "Something went wrong. Please try again." });
      setLoading(false);
      setUploadProgress(null);
    } finally {
      inFlight.current = false;
      abortRef.current = null;
    }
  }

  if (loading) {
    return (
      <div className="px-4 py-16 sm:py-24">
        <AnalysisLoader uploadProgress={uploadProgress} onCancel={() => abortRef.current?.abort()} />
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-8 max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Analyze your resume</h1>
        <p className="mt-2 text-fg-muted">Add your resume and the job description you&apos;re targeting.</p>
      </div>

      {errors.submit && (
        <div role="alert" className="mb-6 flex items-start gap-3 rounded-xl border border-bad/30 bg-bad-soft p-4 text-sm text-bad">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-medium">Analysis failed</p>
            <p className="mt-0.5">{errors.submit}</p>
          </div>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
        <ResumeUploader
          mode={mode}
          onModeChange={(m) => {
            setMode(m);
            setErrors((x) => ({ ...x, resume: null }));
          }}
          file={file}
          onFileChange={(f) => {
            setFile(f);
            setErrors((x) => ({ ...x, resume: null }));
          }}
          resumeText={resumeText}
          onResumeTextChange={(t) => {
            setResumeText(t);
            if (errors.resume) setErrors((x) => ({ ...x, resume: null }));
          }}
          error={errors.resume}
          disabled={loading}
        />
        <JobDescriptionEditor
          value={jd}
          onChange={(t) => {
            setJd(t);
            if (errors.jd) setErrors((x) => ({ ...x, jd: null }));
          }}
          error={errors.jd}
          disabled={loading}
        />
      </div>

      <div className="mt-8">
        <AnalysisOptions promptVersion={promptVersion} onChange={setPromptVersion} disabled={loading} />
      </div>

      <div className="mt-8 flex flex-col-reverse items-stretch gap-4 border-t border-border pt-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-2 text-xs text-fg-subtle">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Contact details are removed before analysis. Nothing is stored.
        </p>
        <AnalyzeButton loading={loading} />
      </div>
    </form>
  );
}
