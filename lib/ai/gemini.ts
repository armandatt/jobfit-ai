import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { ModelError, type GenerateRequest, type GenerateResult, type ModelClient } from "./model-client";

// gemini-2.5-* is closed to new API keys (404). 3.5-flash chosen as the default after a live
// check on 2026-11-21: 3.8-flash returned 503 "high demand"; 3.5-flash + LOW thinking ≈ 21 s.
const DEFAULT_MODEL = "gemini-3.5-flash";
const DEFAULT_THINKING_LEVEL = ThinkingLevel.LOW;
const DEFAULT_TIMEOUT_MS = 120_000;
const TRANSIENT_RETRIES = 2;

/** Sent with every request; recorded verbatim in evaluation manifests. */
export const GEMINI_GENERATION_CONFIG = {
  temperature: 0.2,
  responseMimeType: "application/json",
  structuredOutput: "responseJsonSchema (native, schema-enforced)",
} as const;

export interface GeminiConfig {
  apiKey: string;
  model: string;
  timeoutMs: number;
  thinkingLevel: ThinkingLevel | null;
}

function parseThinkingLevel(v: string | undefined): ThinkingLevel | null {
  const t = v?.trim().toUpperCase();
  if (!t) return DEFAULT_THINKING_LEVEL;
  if (t === "DEFAULT" || t === "NONE") return null; // let the model decide
  return (Object.values(ThinkingLevel) as string[]).includes(t) ? (t as ThinkingLevel) : DEFAULT_THINKING_LEVEL;
}

export function geminiConfigFromEnv(env: NodeJS.ProcessEnv = process.env): GeminiConfig {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new ModelError("config", "GEMINI_API_KEY is not configured.");
  const timeout = Number(env.GEMINI_TIMEOUT_MS);
  return {
    apiKey,
    model: env.GEMINI_MODEL?.trim() || DEFAULT_MODEL,
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
    thinkingLevel: parseThinkingLevel(env.GEMINI_THINKING_LEVEL),
  };
}

export function createGeminiClient(config: GeminiConfig = geminiConfigFromEnv()): ModelClient {
  const ai = new GoogleGenAI({ apiKey: config.apiKey });

  /** Transient provider overload (429/5xx) is retried with backoff; anything else fails fast. */
  async function generateDetailed(req: GenerateRequest): Promise<GenerateResult> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await generateOnce(req);
      } catch (err) {
        const status = (err as { status?: number }).status;
        if (attempt >= TRANSIENT_RETRIES || !(status === 429 || (status && status >= 500))) throw toModelError(err);
        await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
      }
    }
  }

  function toModelError(err: unknown): ModelError {
    if (err instanceof ModelError) return err;
    // Deliberately drop the provider's message (may contain request details).
    return new ModelError("provider", "Model request failed.");
  }

  async function generateOnce(req: GenerateRequest): Promise<GenerateResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const res = await ai.models.generateContent({
        model: config.model,
        contents: [{ role: "user", parts: [{ text: req.user }] }],
        config: {
          systemInstruction: req.system,
          responseMimeType: GEMINI_GENERATION_CONFIG.responseMimeType,
          responseJsonSchema: req.responseSchema,
          temperature: GEMINI_GENERATION_CONFIG.temperature,
          ...(config.thinkingLevel ? { thinkingConfig: { thinkingLevel: config.thinkingLevel } } : {}),
          abortSignal: controller.signal,
        },
      });
      const text = res.text;
      if (!text) throw new ModelError("provider", "Model returned an empty response.");
      const u = res.usageMetadata;
      return {
        text,
        usage: {
          inputTokens: u?.promptTokenCount ?? null,
          outputTokens: u?.candidatesTokenCount ?? null,
          reasoningTokens: u?.thoughtsTokenCount ?? null,
        },
      };
    } catch (err) {
      if (controller.signal.aborted) throw new ModelError("timeout", "Model request timed out.");
      throw err; // classified (and sanitized) by generateDetailed
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    name: `gemini:${config.model}`,
    generationConfig: {
      ...GEMINI_GENERATION_CONFIG,
      thinkingLevel: config.thinkingLevel ?? "model default",
      timeoutMs: config.timeoutMs,
      transientRetries: TRANSIENT_RETRIES,
    },
    generateDetailed,
    generate: async (req) => (await generateDetailed(req)).text,
  };
}
