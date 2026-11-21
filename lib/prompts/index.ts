import type { PromptTemplate, PromptVersion } from "./prompt-types";
import { promptV0 } from "./v0";
import { promptV1 } from "./v1";
import { promptV2 } from "./v2";

export const PROMPTS: Record<PromptVersion, PromptTemplate> = {
  v0: promptV0,
  v1: promptV1,
  v2: promptV2,
};

export function getPrompt(version: PromptVersion): PromptTemplate {
  return PROMPTS[version];
}

/** Appended on the single retry after a schema/consistency/grounding failure. */
export function correctionInstruction(issues: string[]): string {
  return [
    "Your previous response was rejected by automated validation for these reasons:",
    ...issues.slice(0, 15).map((i) => `- ${i}`),
    "",
    "Produce a corrected response from scratch. Follow the schema exactly, keep every criterion score within its maximum,",
    "set match_score to the exact sum of the criterion scores, copy 'original' bullets and 'evidence' quotes verbatim from the resume,",
    "and do not add any number, technology or achievement that is not in the original bullet.",
  ].join("\n");
}
