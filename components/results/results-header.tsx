"use client";

import { Plus, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AnalysisResponse } from "@/lib/client/analyze-api";
import { CopyButton } from "./copy-button";

export function ResultsHeader({
  response,
  sourceLabel,
  onNewAnalysis,
}: {
  response: AnalysisResponse;
  sourceLabel: string;
  onNewAnalysis: () => void;
}) {
  const { data, metadata } = response;
  return (
    <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Your analysis</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-muted">
          <span>{sourceLabel}</span>
          <span aria-hidden="true">·</span>
          <span>Prompt {metadata.promptVersion.toUpperCase()}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-xs">{metadata.model}</span>
        </p>
      </div>
      <div className="no-print flex flex-wrap gap-2">
        <CopyButton text={JSON.stringify(data, null, 2)} label="Copy JSON" />
        <Button variant="secondary" size="sm" onClick={() => window.print()}>
          <Printer className="h-4 w-4" aria-hidden="true" />
          Save as PDF
        </Button>
        <Button size="sm" onClick={onNewAnalysis}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          New analysis
        </Button>
      </div>
    </div>
  );
}
