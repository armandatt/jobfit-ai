"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AnalyzeButton({ loading, disabled }: { loading: boolean; disabled?: boolean }) {
  return (
    <Button type="submit" size="lg" disabled={loading || disabled} aria-busy={loading} className="w-full sm:w-auto sm:min-w-48">
      {loading ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          Analyzing…
        </>
      ) : (
        <>
          Analyze Resume
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </>
      )}
    </Button>
  );
}
