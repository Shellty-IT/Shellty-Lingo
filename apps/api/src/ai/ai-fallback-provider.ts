import { ServiceUnavailableException } from "@nestjs/common";
import type { ApiEnvironment } from "@shellty/config";

import {
  DeterministicLearningProvider,
  type AiProvider,
  type AiTurnRequest,
  type AiTurnResult,
} from "./ai-provider";
import { GeminiProvider } from "./ai-gemini-provider";
import { GroqProvider } from "./ai-groq-provider";
import { configuredAiProviders } from "./ai-model-client";
import { AiProviderChain } from "./ai-provider-chain";

export const CONVERSATION_AI_PROVIDER = Symbol("CONVERSATION_AI_PROVIDER");

export interface AiTurnOutcome {
  result: AiTurnResult;
  servedBy: string;
}

/**
 * Ordered chain of AI providers with per-provider circuit breakers. Each turn is
 * tried against providers in order; the first that returns a valid result wins.
 * The last link is always the deterministic fallback, so a turn never fails just
 * because every remote provider is rate-limited or down (docs/engineering-guidelines.md §7, §13).
 */
export class CompositeAiProvider implements AiProvider {
  readonly name = "composite";
  private readonly chain: AiProviderChain<AiProvider>;

  constructor(providers: AiProvider[]) {
    if (providers.length === 0)
      throw new Error("CompositeAiProvider requires at least one provider.");
    this.chain = new AiProviderChain(providers);
  }

  async completeTurn(request: AiTurnRequest): Promise<AiTurnResult> {
    return (await this.completeTurnDetailed(request)).result;
  }

  /** Like completeTurn but also reports which provider served the turn. */
  async completeTurnDetailed(request: AiTurnRequest): Promise<AiTurnOutcome> {
    const { provider, result } = await this.chain.run(
      (candidate) => candidate.completeTurn(request),
      () =>
        new ServiceUnavailableException({
          code: "AI_TEMPORARILY_UNAVAILABLE",
          message: "No AI provider could serve the turn.",
        }),
    );
    return { result, servedBy: provider.name };
  }
}

/**
 * Build the conversation provider chain from configuration. Providers listed in
 * AI_PROVIDER_ORDER are included only when their API key is present; the
 * deterministic fallback is always appended as the final link.
 */
export function createConversationProvider(
  env: ApiEnvironment,
): CompositeAiProvider {
  return new CompositeAiProvider([
    ...configuredAiProviders(env).map(({ name, config }) =>
      name === "gemini" ? new GeminiProvider(config) : new GroqProvider(config),
    ),
    new DeterministicLearningProvider(),
  ]);
}
