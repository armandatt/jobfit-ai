/**
 * OpenAI (GPT) provider for model comparison (RQ2). Uses the Chat Completions REST API
 * directly via fetch, so no extra SDK dependency. Not used by the production route.
 */
import { ModelError, type GenerateRequest, type GenerateResult, type ModelClient } from "./model-client";

const DEFAULT_MODEL = "gpt-4.1-mini";
const DEFAULT_TIMEOUT_MS = 120_000;
const ENDPOINT = "https://api.openai.com/v1/chat/completions";

export interface OpenAIConfig {
  apiKey: string;
  model: string;
  timeoutMs: number;
  /** Reasoning models (o-series, gpt-5*) reject `temperature`; it is omitted for them. */
  temperature: number | null;
}

export function supportsTemperature(model: string): boolean {
  return !/^(o\d|gpt-5)/i.test(model);
}

export function openAIConfigFromEnv(env: NodeJS.ProcessEnv = process.env): OpenAIConfig {
  const apiKey = env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new ModelError("config", "OPENAI_API_KEY is not configured.");
  const model = env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
  const timeout = Number(env.OPENAI_TIMEOUT_MS);
  return {
    apiKey,
    model,
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : DEFAULT_TIMEOUT_MS,
    temperature: supportsTemperature(model) ? 0.2 : null,
  };
}

export function createOpenAIClient(config: OpenAIConfig = openAIConfigFromEnv(), fetchImpl: typeof fetch = fetch): ModelClient {
  const generationConfig = {
    temperature: config.temperature ?? "provider default (not supported by model)",
    responseFormat: "json_schema (strict: false — schema guides output; Zod validates afterwards)",
    timeoutMs: config.timeoutMs,
  };

  async function generateDetailed(req: GenerateRequest): Promise<GenerateResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), config.timeoutMs);
    try {
      const res = await fetchImpl(ENDPOINT, {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${config.apiKey}` },
        body: JSON.stringify({
          model: config.model,
          messages: [
            { role: "system", content: req.system },
            { role: "user", content: req.user },
          ],
          // strict:false because strict mode restricts some JSON Schema keywords used by our Zod schema.
          response_format: { type: "json_schema", json_schema: { name: "resume_analysis", schema: req.responseSchema, strict: false } },
          ...(config.temperature !== null ? { temperature: config.temperature } : {}),
        }),
      });
      if (!res.ok) throw new ModelError("provider", `Model request failed (HTTP ${res.status}).`);
      const json = (await res.json()) as {
        choices?: { message?: { content?: string | null } }[];
        usage?: { prompt_tokens?: number; completion_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number } };
      };
      const text = json.choices?.[0]?.message?.content;
      if (!text) throw new ModelError("provider", "Model returned an empty response.");
      return {
        text,
        usage: {
          inputTokens: json.usage?.prompt_tokens ?? null,
          outputTokens: json.usage?.completion_tokens ?? null,
          reasoningTokens: json.usage?.completion_tokens_details?.reasoning_tokens ?? null,
        },
      };
    } catch (err) {
      if (err instanceof ModelError) throw err;
      if (controller.signal.aborted) throw new ModelError("timeout", "Model request timed out.");
      throw new ModelError("provider", "Model request failed.");
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    name: `openai:${config.model}`,
    generationConfig,
    generateDetailed,
    generate: async (req) => (await generateDetailed(req)).text,
  };
}
