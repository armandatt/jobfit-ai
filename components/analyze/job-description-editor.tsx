"use client";

import { useId } from "react";
import { LIMITS } from "@/lib/validation/request.schema";
import { cn } from "@/lib/utils";

export function JobDescriptionEditor({
  value,
  onChange,
  error,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  disabled?: boolean;
}) {
  const id = useId();
  const errId = useId();
  const count = value.trim().length;
  const over = count > LIMITS.jdMax;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <label htmlFor={id} className="text-[15px] font-semibold tracking-tight">
          Job description
        </label>
      </div>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        rows={14}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errId : undefined}
        placeholder={
          "Paste the full job posting: role summary, responsibilities, required skills, preferred / nice-to-have skills and qualifications.\n\nKeeping the 'Required' and 'Preferred' headings helps separate must-haves from extras."
        }
        className={cn(
          "block min-h-64 w-full resize-y rounded-xl border bg-surface p-4 text-sm leading-relaxed placeholder:text-fg-subtle focus:outline-none focus-visible:border-ring",
          error ? "border-bad" : "border-border-strong",
        )}
      />
      <div className="mt-1.5 flex items-start justify-between gap-3">
        {error ? (
          <p id={errId} role="alert" className="text-sm text-bad">
            {error}
          </p>
        ) : (
          <span />
        )}
        <p className={cn("shrink-0 text-xs tabular-nums", over ? "text-bad" : "text-fg-subtle")}>
          {count.toLocaleString()} / {LIMITS.jdMax.toLocaleString()}
        </p>
      </div>
    </div>
  );
}
