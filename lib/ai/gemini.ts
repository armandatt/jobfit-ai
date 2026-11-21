import { GoogleGenAI } from "@google/genai";
import { ModelError, type GenerateRequest, type ModelClient } from "./model-client";

const DEFAULT_MODEL = "gemini-2.5-flash";
const DEFAULT_TIMEOUT_MS = 30_000;

export interface GeminiConfig {
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export function geminiConfigFromEnv(env: NodeJS.ProcessEnv = process.env): GeminiConfig {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) throw new ModelError("config", "GEMINI_API_KEY is not configured.");
  const timeout = Number(env.GEMINI_TIMEOUT_MS);
  return {
    apiKey,
    model: env.GEMINI_MODEL?.trim() || DEFAULT_MODEL,
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
  };
}

export function createGeminiClient(config: GeminiConfig = geminiConfigFromEnv()): ModelClient {
  const ai = new GoogleGenAI({ apiKey: config.apiKey });

  return {
    name: `gemini:${config.model}`,
    async generate(req: GenerateRequest): Promise<string> {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), config.timeoutMs);
      try {
        const res = await ai.models.generateContent({
          model: config.model,
          contents: [{ role: "user", parts: [{ text: req.user }] }],
          config: {
            systemInstruction: req.system,
            responseMimeType: "application/json",
            responseJsonSchema: req.responseSchema,
            temperature: 0.2,
            abortSignal: controller.signal,
          },
        });
        const text = res.text;
        if (!text) throw new ModelError("provider", "Model returned an empty response.");
        return text;
      } catch (err) {
        if (err instanceof ModelError) throw err;
        if (controller.signal.aborted) throw new ModelError("timeout", "Model request timed out.");
        // Deliberately drop the provider's message (may contain request details).
        throw new ModelError("provider", "Model request failed.");
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
