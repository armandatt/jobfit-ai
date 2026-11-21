import type { PromptVersion } from "@/lib/prompts/prompt-types";

export type Provider = "gemini" | "openai";

export interface Preset {
  description: string;
  providers: Provider[];
  prompts: PromptVersion[];
  cases?: string[];
  repeats: number;
}

/** Representative cases for repeated-run consistency (strong, partial, ambiguous, overlap, fabrication-bait). */
export const CONSISTENCY_CASES = ["TC001", "TC005", "TC012", "TC018", "TC021"];

/** The three standard experiments (RQ1, RQ2, consistency). */
export const PRESETS: Record<string, Preset> = {
  "prompt-comparison": {
    description: "RQ1: Gemini V0 vs V1 vs V2 on all 25 cases (75 calls).",
    providers: ["gemini"],
    prompts: ["v0", "v1", "v2"],
    repeats: 1,
  },
  "model-comparison": {
    description: "RQ2: Gemini vs GPT for V0, V1, V2 on all 25 cases (150 calls). GPT is skipped if OPENAI_API_KEY is missing.",
    providers: ["gemini", "openai"],
    prompts: ["v0", "v1", "v2"],
    repeats: 1,
  },
  consistency: {
    description: "Score consistency: Gemini V2, 5 representative cases × 3 repeats (15 calls).",
    providers: ["gemini"],
    prompts: ["v2"],
    cases: CONSISTENCY_CASES,
    repeats: 3,
  },
  smoke: {
    description: "Cheap integration check: Gemini V0/V1/V2 on TC001 and TC021 (6 calls).",
    providers: ["gemini"],
    prompts: ["v0", "v1", "v2"],
    cases: ["TC001", "TC021"],
    repeats: 1,
  },
};
