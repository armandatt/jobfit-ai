import { ModelAnalysisSchema, type ModelAnalysis } from "@/lib/validation/analysis.schema";

/** Fields that must exist for the response to be usable at all. */
export const REQUIRED_FIELDS = ["matched_skills", "missing_skills", "rewritten_bullets", "criteria", "match_score"] as const;

export interface JsonClassification {
  parseOk: boolean;
  schemaValid: boolean;
  requiredFieldsPresent: boolean;
  analysis: ModelAnalysis | null;
  errors: string[];
}

/** Classify one RAW model response (before any production retry). */
export function classifyResponse(raw: string): JsonClassification {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { parseOk: false, schemaValid: false, requiredFieldsPresent: false, analysis: null, errors: ["not valid JSON"] };
  }
  const obj = json && typeof json === "object" ? (json as Record<string, unknown>) : {};
  const requiredFieldsPresent = REQUIRED_FIELDS.every((f) => f in obj);
  const parsed = ModelAnalysisSchema.safeParse(json);
  if (!parsed.success) {
    return {
      parseOk: true,
      schemaValid: false,
      requiredFieldsPresent,
      analysis: null,
      errors: parsed.error.issues.slice(0, 10).map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
    };
  }
  return { parseOk: true, schemaValid: true, requiredFieldsPresent, analysis: parsed.data, errors: [] };
}

/** JSON Validity Rate = valid / total × 100. Failed API calls are excluded (they produced no response). */
export function jsonValidityRate(records: { status: string; json_valid: boolean }[]): number | null {
  const responded = records.filter((r) => r.status === "success");
  if (responded.length === 0) return null;
  return (responded.filter((r) => r.json_valid).length / responded.length) * 100;
}
