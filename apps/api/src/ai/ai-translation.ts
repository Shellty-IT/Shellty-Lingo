import type { ApiEnvironment } from "@shellty/config";
import type { CourseLanguage, InterfaceLocale } from "@shellty/api-contracts";

import { withRetry } from "./ai-http";
import {
  configuredAiProviders,
  requestGemini,
  requestGroq,
  type AiModelConfig,
} from "./ai-model-client";
import { languageName, parseJsonObject } from "./ai-prompt";
import { AiProviderChain } from "./ai-provider-chain";

export const TRANSLATION_AI_PROVIDER = Symbol("TRANSLATION_AI_PROVIDER");

export interface TranslationRequest {
  text: string;
  sourceLanguage: CourseLanguage;
  targetLocale: InterfaceLocale;
}

export interface TranslationAi {
  translate(request: TranslationRequest): Promise<string>;
}

const MAX_SOURCE_LENGTH = 500;

function translationSystemPrompt(request: TranslationRequest): string {
  return [
    `Translate the ${languageName[request.sourceLanguage]} text into ${languageName[request.targetLocale]}.`,
    "Translate the supplied text faithfully. Return only the translation — no explanations, transliteration or extra text.",
    'Respond with a single minified JSON object and nothing else: {"translation": string}.',
  ].join(" ");
}

function parseTranslation(raw: string): string {
  const parsed = parseJsonObject(raw, "Translation response");
  if (typeof parsed.translation !== "string" || !parsed.translation.trim())
    throw new Error("Translation response was missing `translation`.");
  return parsed.translation.trim();
}

type Translator = TranslationAi & { readonly name: string };

const groqTranslator = (config: AiModelConfig): Translator => ({
  name: "groq",
  translate: (request) =>
    withRetry(async () => {
      const reply = await requestGroq(config, "Groq translation", {
        temperature: 0,
        max_completion_tokens: 256,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: translationSystemPrompt(request) },
          { role: "user", content: request.text.slice(0, MAX_SOURCE_LENGTH) },
        ],
      });
      return parseTranslation(reply.content);
    }, config.maxRetries),
});

const geminiTranslator = (config: AiModelConfig): Translator => ({
  name: "gemini",
  translate: (request) =>
    withRetry(async () => {
      const reply = await requestGemini(config, "Gemini translation", {
        systemInstruction: {
          parts: [{ text: translationSystemPrompt(request) }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: request.text.slice(0, MAX_SOURCE_LENGTH) }],
          },
        ],
        generationConfig: { responseMimeType: "application/json" },
      });
      return parseTranslation(reply.content);
    }, config.maxRetries),
});

/**
 * Ordered translation chain with per-provider circuit breakers. Unlike the
 * conversation chain there is no deterministic last resort: when no provider can
 * translate, translate() throws and the caller falls back to "no translation".
 */
class CompositeTranslator implements TranslationAi {
  private readonly chain: AiProviderChain<Translator>;

  constructor(providers: Translator[]) {
    this.chain = new AiProviderChain(providers);
  }

  async translate(request: TranslationRequest): Promise<string> {
    const { result } = await this.chain.run(
      (provider) => provider.translate(request),
      () => new Error("No translation provider available."),
    );
    return result;
  }
}

/**
 * Build the translation provider from configuration, or null when translation is
 * disabled or no provider key is present. A null result means the dictionary
 * keeps its original behaviour (reviewed content only).
 */
export function createTranslationProvider(
  env: ApiEnvironment,
): TranslationAi | null {
  if (!env.AI_TRANSLATION_ENABLED) return null;
  const providers = configuredAiProviders(env).map(({ name, config }) =>
    name === "gemini" ? geminiTranslator(config) : groqTranslator(config),
  );
  return providers.length > 0 ? new CompositeTranslator(providers) : null;
}
