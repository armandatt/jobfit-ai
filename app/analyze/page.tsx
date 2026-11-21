import type { Metadata } from "next";
import { AnalyzeWorkspace } from "@/components/analyze/analyze-workspace";

export const metadata: Metadata = { title: "Analyze" };

export default function AnalyzePage() {
  return <AnalyzeWorkspace />;
}
