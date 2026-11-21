"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { AnalysisResponse } from "@/lib/client/analyze-api";

export interface StoredAnalysis {
  response: AnalysisResponse;
  /** "PDF upload" / "DOCX upload" / "Pasted text" — never the file name or content. */
  sourceLabel: string;
  completedAt: number;
}

interface AnalysisContextValue {
  analysis: StoredAnalysis | null;
  setAnalysis: (a: StoredAnalysis) => void;
  reset: () => void;
}

const AnalysisContext = createContext<AnalysisContextValue | null>(null);

/**
 * In-memory only: results survive client-side navigation within the tab, and are
 * gone on refresh. Nothing is written to localStorage/sessionStorage.
 */
export function AnalysisProvider({ children, initialAnalysis = null }: { children: ReactNode; initialAnalysis?: StoredAnalysis | null }) {
  const [analysis, setAnalysisState] = useState<StoredAnalysis | null>(initialAnalysis);
  const setAnalysis = useCallback((a: StoredAnalysis) => setAnalysisState(a), []);
  const reset = useCallback(() => setAnalysisState(null), []);
  const value = useMemo(() => ({ analysis, setAnalysis, reset }), [analysis, setAnalysis, reset]);
  return <AnalysisContext.Provider value={value}>{children}</AnalysisContext.Provider>;
}

export function useAnalysis(): AnalysisContextValue {
  const ctx = useContext(AnalysisContext);
  if (!ctx) throw new Error("useAnalysis must be used inside <AnalysisProvider>.");
  return ctx;
}
