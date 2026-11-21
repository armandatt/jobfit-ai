/** Minimal provider interface so Gemini can be mocked in tests and OpenAI added later. */
export interface GenerateRequest {
  system: string;
  user: string;
  /** JSON Schema for native structured output. */
  responseSchema: Record<string, unknown>;
}

/** Token counts exactly as reported by the provider; null when not exposed. */
export interface TokenUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  /** Reasoning/"thinking" tokens billed separately by some providers. */
  reasoningTokens: number | null;
}

export interface GenerateResult {
  text: string;
  usage: TokenUsage;
}

export interface ModelClient {
  /** Provider/model identifier reported in metadata, e.g. "gemini:gemini-3.5-flash". */
  readonly name: string;
  /** Returns the raw text of the model response (expected to be JSON). */
  generate(req: GenerateRequest): Promise<string>;
  /** Same call, plus provider-reported token usage (used by the evaluation framework). */
  generateDetailed?(req: GenerateRequest): Promise<GenerateResult>;
  /** Generation settings actually sent to the provider (recorded for reproducibility). */
  readonly generationConfig?: Record<string, unknown>;
}

export type ModelErrorKind = "timeout" | "provider" | "config";

/** Sanitized provider error: never carries raw provider messages or keys. */
export class ModelError extends Error {
  constructor(
    readonly kind: ModelErrorKind,
    message: string,
  ) {
    super(message);
    this.name = "ModelError";
  }
}
