"use client";

import { FileText, Type, UploadCloud, X, RefreshCw } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";
import { MAX_UPLOAD_BYTES } from "@/lib/documents/limits";
import { LIMITS } from "@/lib/validation/request.schema";
import { validateResumeFile } from "@/lib/client/validate-input";
import { cn, formatBytes } from "@/lib/utils";

export type ResumeMode = "file" | "text";

export interface ResumeUploaderProps {
  mode: ResumeMode;
  onModeChange: (m: ResumeMode) => void;
  file: File | null;
  onFileChange: (f: File | null) => void;
  resumeText: string;
  onResumeTextChange: (t: string) => void;
  error?: string | null;
  disabled?: boolean;
}

const ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function ResumeUploader(props: ResumeUploaderProps) {
  const { mode, onModeChange, file, onFileChange, resumeText, onResumeTextChange, error, disabled } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const ids = { label: useId(), help: useId(), err: useId(), text: useId() };
  const shownError = fileError ?? error ?? null;

  function accept(f: File | undefined) {
    if (!f) return;
    const problem = validateResumeFile(f);
    setFileError(problem);
    onFileChange(problem ? null : f);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (disabled) return;
    if (e.dataTransfer.files.length > 1) {
      setFileError("Drop a single file.");
      return;
    }
    accept(e.dataTransfer.files[0]);
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 id={ids.label} className="text-[15px] font-semibold tracking-tight">
          Resume
        </h2>
        <div role="group" aria-label="Resume input method" className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5 text-sm">
          {(
            [
              ["file", "Upload", UploadCloud],
              ["text", "Paste text", Type],
            ] as const
          ).map(([m, label, Icon]) => (
            <button
              key={m}
              type="button"
              aria-pressed={mode === m}
              disabled={disabled}
              onClick={() => {
                setFileError(null);
                onModeChange(m);
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition-colors",
                mode === m ? "bg-surface text-fg shadow-sm" : "text-fg-muted hover:text-fg",
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {mode === "file" ? (
        file ? (
          <div className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium" title={file.name}>
                {file.name}
              </p>
              <p className="text-xs text-fg-subtle">
                {file.name.split(".").pop()?.toUpperCase()} · {formatBytes(file.size)}
              </p>
            </div>
            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className="rounded-md p-2 text-fg-muted hover:bg-surface-2 hover:text-fg"
              aria-label="Replace file"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                onFileChange(null);
                if (inputRef.current) inputRef.current.value = "";
              }}
              className="rounded-md p-2 text-fg-muted hover:bg-surface-2 hover:text-fg"
              aria-label="Remove file"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!disabled) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            data-testid="dropzone"
            className={cn(
              "flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-10 text-center transition-colors sm:py-14",
              dragging ? "border-accent bg-accent-soft" : "border-border-strong bg-surface",
              shownError && "border-bad",
            )}
          >
            <UploadCloud className="h-7 w-7 text-fg-subtle" aria-hidden="true" />
            <p className="mt-3 text-sm font-medium">Drag and drop your resume</p>
            <p id={ids.help} className="mt-1 text-xs text-fg-subtle">
              PDF or DOCX · up to {MAX_UPLOAD_BYTES / 1024 / 1024} MB · text-based (not scanned)
            </p>
            <button
              type="button"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
              className="mt-4 inline-flex h-9 items-center rounded-lg border border-border-strong bg-surface px-3.5 text-sm font-medium hover:bg-surface-2"
            >
              Browse files
            </button>
          </div>
        )
      ) : (
        <div>
          <label htmlFor={ids.text} className="sr-only">
            Resume text
          </label>
          <textarea
            id={ids.text}
            value={resumeText}
            onChange={(e) => onResumeTextChange(e.target.value)}
            disabled={disabled}
            rows={12}
            aria-invalid={Boolean(shownError)}
            aria-describedby={shownError ? ids.err : undefined}
            placeholder="Paste your full resume: education, skills, projects, experience and certifications."
            className={cn(
              "block w-full resize-y rounded-xl border bg-surface p-4 text-sm leading-relaxed placeholder:text-fg-subtle focus:outline-none focus-visible:border-ring",
              shownError ? "border-bad" : "border-border-strong",
            )}
          />
          <p className="mt-1.5 text-right text-xs tabular-nums text-fg-subtle">
            {resumeText.trim().length.toLocaleString()} / {LIMITS.resumeMax.toLocaleString()}
          </p>
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-labelledby={ids.label}
        data-testid="resume-file-input"
        onChange={(e) => accept(e.target.files?.[0])}
      />

      {shownError && (
        <p id={ids.err} role="alert" className="mt-2 text-sm text-bad">
          {shownError}
        </p>
      )}
    </div>
  );
}
