import type { DocumentErrorCode } from "@/lib/documents/errors";

export type { AnalysisResult, ModelAnalysis } from "@/lib/validation/analysis.schema";
export type { AnalyzeRequest } from "@/lib/validation/request.schema";
export type { PromptVersion } from "@/lib/prompts/prompt-types";
export type { CriterionKey } from "@/lib/scoring/rubric";

export interface AnalysisMetadata {
  model: string;
  promptVersion: string;
  rubricVersion: string;
  attempts: number;
  /** Missing skills split by JD priority (public contract keeps a flat list). */
  missingRequired: string[];
  missingPreferred: string[];
  /** Counts only — never the redacted values. */
  redactions: Record<string, number>;
  warnings: string[];
}

export type AnalyzeErrorCode =
  | DocumentErrorCode
  | "INVALID_INPUT"
  | "PAYLOAD_TOO_LARGE"
  | "CONFIG_ERROR"
  | "MODEL_TIMEOUT"
  | "MODEL_ERROR"
  | "INVALID_MODEL_OUTPUT";
