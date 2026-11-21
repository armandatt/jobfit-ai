"use client";

import { ChevronRight } from "lucide-react";
import type { PromptVersion } from "@/lib/prompts/prompt-types";
import { cn } from "@/lib/utils";

/** Mirrors lib/prompts/* descriptions without shipping prompt text to the browser. */
const VERSIONS: { value: PromptVersion; label: string; hint: string }[] = [
  { value: "v2", label: "V2 · Recommended", hint: "Rubric, few-shot examples and anti-fabrication rules" },
  { value: "v1", label: "V1", hint: "Role prompt with scoring rubric" },
  { value: "v0", label: "V0 · Baseline", hint: "Milestone 1 baseline, for comparison" },
];

export function AnalysisOptions({
  promptVersion,
  onChange,
  disabled,
}: {
  promptVersion: PromptVersion;
  onChange: (v: PromptVersion) => void;
  disabled?: boolean;
}) {
  return (
    <details className="group rounded-xl border border-border bg-surface">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2 font-medium">
          <ChevronRight className="h-4 w-4 text-fg-subtle transition-transform group-open:rotate-90" aria-hidden="true" />
          Advanced options
        </span>
        <span className="text-xs text-fg-subtle">Prompt {promptVersion.toUpperCase()}</span>
      </summary>
      <fieldset className="border-t border-border px-4 py-4" disabled={disabled}>
        <legend className="sr-only">Prompt version</legend>
        <p className="mb-3 text-xs text-fg-muted">Prompt version (for comparing prompt-engineering iterations)</p>
        <div className="grid gap-2 sm:grid-cols-3">
          {VERSIONS.map((v) => (
            <label
              key={v.value}
              className={cn(
                "cursor-pointer rounded-lg border p-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring",
                promptVersion === v.value ? "border-accent bg-accent-soft" : "border-border hover:bg-surface-2",
              )}
            >
              <input
                type="radio"
                name="promptVersion"
                value={v.value}
                checked={promptVersion === v.value}
                onChange={() => onChange(v.value)}
                className="sr-only"
              />
              <span className="block font-medium">{v.label}</span>
              <span className="mt-0.5 block text-xs text-fg-muted">{v.hint}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </details>
  );
}
