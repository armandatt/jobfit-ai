"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

export function CopyButton({
  text,
  label,
  copiedLabel = "Copied",
  iconOnly = false,
  variant = "secondary",
}: {
  text: string;
  label: string;
  copiedLabel?: string;
  iconOnly?: boolean;
  variant?: "secondary" | "ghost";
}) {
  const [state, setState] = useState<"idle" | "copied" | "error">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 1800);
    return () => clearTimeout(t);
  }, [state]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch {
      setState("error");
    }
  }

  const Icon = state === "copied" ? Check : Copy;
  const current = state === "copied" ? copiedLabel : state === "error" ? "Copy failed" : label;
  return (
    <Button variant={variant} size="sm" onClick={copy} aria-label={iconOnly ? current : undefined} title={iconOnly ? label : undefined}>
      <Icon className={state === "copied" ? "h-4 w-4 text-good" : "h-4 w-4"} aria-hidden="true" />
      {!iconOnly && <span>{current}</span>}
      <span className="sr-only" aria-live="polite">
        {state === "copied" ? copiedLabel : ""}
      </span>
    </Button>
  );
}
