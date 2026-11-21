import { z } from "zod";
import { PROMPT_VERSIONS, DEFAULT_PROMPT_VERSION } from "@/lib/prompts/prompt-types";

export const LIMITS = {
  resumeMin: 50,
  resumeMax: 20_000,
  jdMin: 50,
  jdMax: 15_000,
  /** Raw HTTP body cap in bytes. */
  bodyMaxBytes: 100_000,
} as const;

export const AnalyzeRequestSchema = z
  .object({
    resumeText: z
      .string({ error: "resumeText must be a string." })
      .trim()
      .min(LIMITS.resumeMin, `resumeText must be at least ${LIMITS.resumeMin} characters.`)
      .max(LIMITS.resumeMax, `resumeText must be at most ${LIMITS.resumeMax} characters.`),
    jobDescription: z
      .string({ error: "jobDescription must be a string." })
      .trim()
      .min(LIMITS.jdMin, `jobDescription must be at least ${LIMITS.jdMin} characters.`)
      .max(LIMITS.jdMax, `jobDescription must be at most ${LIMITS.jdMax} characters.`),
    promptVersion: z.enum(PROMPT_VERSIONS).default(DEFAULT_PROMPT_VERSION),
  })
  .strict();

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;
