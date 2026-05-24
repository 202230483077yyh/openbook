import type {
  HermesRunRequest,
  HermesRunResult,
  HermesStreamEvent,
  ProviderName,
} from "@openbook/shared";
import type { ProviderAdapter } from "./adapter.js";
import { OpenAIAdapter } from "./adapters/openai.js";

/**
 * Model Gateway — the unified entry point for all model calls.
 * Routes requests to the appropriate provider adapter.
 * @see Design Doc §12.1
 */
export class ModelGateway {
  private adapters: Map<string, ProviderAdapter> = new Map();

  constructor() {
    // Register default adapters
    this.registerAdapter(new OpenAIAdapter());
  }

  registerAdapter(adapter: ProviderAdapter): void {
    this.adapters.set(adapter.provider, adapter);
  }

  private getAdapter(provider: ProviderName): ProviderAdapter {
    const adapter = this.adapters.get(provider);
    if (!adapter) {
      throw new Error(
        `No adapter registered for provider: ${provider}. ` +
        `Available: ${[...this.adapters.keys()].join(", ")}`
      );
    }
    return adapter;
  }

  /**
   * Execute a non-streaming model call.
   */
  async run(req: HermesRunRequest): Promise<HermesRunResult> {
    const adapter = this.getAdapter(req.modelRoute.provider);
    return adapter.run(req);
  }

  /**
   * Execute a streaming model call.
   */
  stream(req: HermesRunRequest): AsyncIterable<HermesStreamEvent> {
    const adapter = this.getAdapter(req.modelRoute.provider);
    return adapter.stream(req);
  }

  /**
   * Estimate token cost before running.
   */
  async estimate(req: HermesRunRequest): Promise<{
    estimatedInputTokens: number;
    estimatedOutputTokens: number;
    cachedTokenEstimate: number;
  }> {
    // Sum up token estimates from context pack blocks
    let totalTokens = 0;
    let cacheableTokens = 0;

    for (const block of req.contextPack.blocks) {
      totalTokens += block.tokenEstimate;
      if (!block.volatile) {
        cacheableTokens += block.tokenEstimate;
      }
    }

    return {
      estimatedInputTokens: totalTokens,
      estimatedOutputTokens: Math.min(4096, Math.ceil(totalTokens * 0.3)),
      cachedTokenEstimate: cacheableTokens,
    };
  }
}
