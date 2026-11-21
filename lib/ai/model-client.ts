/** Minimal provider interface so Gemini can be mocked in tests and OpenAI added later. */
export interface GenerateRequest {
  system: string;
  user: string;
  /** JSON Schema for native structured output. */
  responseSchema: Record<string, unknown>;
}

export interface ModelClient {
  /** Provider/model identifier reported in metadata, e.g. "gemini:gemini-2.5-flash". */
  readonly name: string;
  /** Returns the raw text of the model response (expected to be JSON). */
  generate(req: GenerateRequest): Promise<string>;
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
