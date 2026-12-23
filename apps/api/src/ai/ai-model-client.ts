import type { ApiEnvironment } from "@shellty/config";

import { assertAiHttpResponse, fetchWithTimeout } from "./ai-http";

export interface AiModelConfig {
  apiKey: string;
  model: string;
  timeoutMs: number;
  maxRetries: number;
}

export interface AiModelReply {
  content: string;
  truncated: boolean;
  inputTokens?: number;
  outputTokens?: number;
}

type AiProviderName = ApiEnvironment["AI_PROVIDER_ORDER"][number];

export type ConfiguredAiProvider = {
  name: AiProviderName;
  config: AiModelConfig;
};

export function configuredAiProviders(
  env: ApiEnvironment,
): ConfiguredAiProvider[] {
  const access = {
    gemini: { apiKey: env.GEMINI_API_KEY, model: env.GEMINI_MODEL },
    groq: { apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL },
  };
  return env.AI_PROVIDER_ORDER.flatMap((name) => {
    const { apiKey, model } = access[name];
    return apiKey
      ? [
          {
            name,
            config: {
              apiKey,
              model,
              timeoutMs: env.AI_REQUEST_TIMEOUT_MS,
              maxRetries: env.AI_MAX_RETRIES,
            },
          },
        ]
      : [];
  });
}

interface GeminiResponse {
  candidates?: Array<{
    content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    finishReason?: string;
  }>;
  usageMetadata?: {
    promptTokenCount?: number;
    candidatesTokenCount?: number;
  };
}

export async function requestGemini(
  config: AiModelConfig,
  label: string,
  payload: Record<string, unknown>,
): Promise<AiModelReply> {
  const response = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      config.model,
    )}:generateContent`,
    {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        "x-goog-api-key": config.apiKey,
      },
      body: JSON.stringify(payload),
    },
    config.timeoutMs,
  );
  assertAiHttpResponse(response, label);
  const body = (await response.json()) as GeminiResponse;
  const candidate = body.candidates?.[0];
  return modelReply(label, {
    content: candidate?.content?.parts
      ?.filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join(""),
    truncated: candidate?.finishReason === "MAX_TOKENS",
    inputTokens: body.usageMetadata?.promptTokenCount,
    outputTokens: body.usageMetadata?.candidatesTokenCount,
  });
}

interface GroqResponse {
  choices?: Array<{
    message?: { content?: string };
    finish_reason?: string;
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export async function requestGroq(
  config: AiModelConfig,
  label: string,
  payload: Record<string, unknown>,
): Promise<AiModelReply> {
  const response = await fetchWithTimeout(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${config.apiKey}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ model: config.model, ...payload }),
    },
    config.timeoutMs,
  );
  assertAiHttpResponse(response, label);
  const body = (await response.json()) as GroqResponse;
  const choice = body.choices?.[0];
  return modelReply(label, {
    content: choice?.message?.content,
    truncated: choice?.finish_reason === "length",
    inputTokens: body.usage?.prompt_tokens,
    outputTokens: body.usage?.completion_tokens,
  });
}

function modelReply(
  label: string,
  reply: Omit<AiModelReply, "content"> & { content?: string },
): AiModelReply {
  if (!reply.content) throw new Error(`${label} response had no content.`);
  return { ...reply, content: reply.content };
}

export const strictJsonSchema = (
  name: string,
  properties: Record<string, unknown>,
) => ({
  type: "json_schema",
  json_schema: {
    name,
    strict: true,
    schema: {
      type: "object",
      additionalProperties: false,
      required: Object.keys(properties),
      properties,
    },
  },
});
