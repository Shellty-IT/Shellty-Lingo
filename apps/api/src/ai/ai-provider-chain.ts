import { AiCircuitBreaker } from "./ai-provider";

export class AiProviderChain<Provider extends { readonly name: string }> {
  private readonly links: Array<{
    provider: Provider;
    breaker: AiCircuitBreaker;
  }>;

  constructor(providers: Provider[]) {
    this.links = providers.map((provider) => ({
      provider,
      breaker: new AiCircuitBreaker(),
    }));
  }

  async run<Result>(
    operation: (provider: Provider) => Promise<Result>,
    unavailable: () => Error,
  ): Promise<{ provider: Provider; result: Result }> {
    let lastError: unknown;
    for (const { provider, breaker } of this.links) {
      if (!breaker.canRequest()) continue;
      try {
        const result = await operation(provider);
        breaker.success();
        return { provider, result };
      } catch (error) {
        breaker.failure();
        lastError = error;
      }
    }
    throw lastError instanceof Error ? lastError : unavailable();
  }
}
