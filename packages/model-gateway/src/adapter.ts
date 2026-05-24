import type {
  HermesRunRequest,
  HermesRunResult,
  HermesStreamEvent,
  CacheUsage,
} from "@openbook/shared";

/**
 * Provider Adapter interface.
 * Each model provider implements this to compile HermesRunRequest
 * into provider-specific format and parse usage back.
 * @see Design Doc §12.2
 */
export interface ProviderAdapter {
  readonly provider: string;

  /**
   * Compile a Hermes request into provider-native request body.
   */
  compile(req: HermesRunRequest): unknown;

  /**
   * Execute a non-streaming request.
   */
  run(req: HermesRunRequest): Promise<HermesRunResult>;

  /**
   * Execute a streaming request.
   */
  stream(req: HermesRunRequest): AsyncIterable<HermesStreamEvent>;

  /**
   * Parse cache usage from provider-specific response.
   */
  parseUsage(raw: unknown): CacheUsage;

  /**
   * Whether this provider supports explicit cache control (e.g. Anthropic cache_control).
   */
  supportsExplicitCacheControl(): boolean;

  /**
   * Whether this provider reports cached token counts.
   */
  supportsCachedTokenAccounting(): boolean;
}
