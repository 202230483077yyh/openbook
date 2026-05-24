import type { ContextPack } from "./context-pack.js";

/**
 * Model Gateway types.
 * @see Design Doc §12
 */

export type ProviderName =
  | "openai"
  | "anthropic"
  | "gemini"
  | "ollama"
  | "vllm"
  | "openrouter"
  | "lmstudio";

export type ModelRoute = {
  provider: ProviderName;
  model: string;
  apiKey?: string;
  baseUrl?: string;
};

export type ToolDefinition = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type UserTurn = {
  text: string;
  selectedText?: string;
  figureRef?: string;
  pageNumber?: number;
};

export type CachePreference = {
  enableProviderCache: boolean;
  warmupOnSessionStart: boolean;
  keepalive: boolean;
};

export type HermesRunRequest = {
  modelRoute: ModelRoute;
  agentId: string;
  contextPack: ContextPack;
  tools: ToolDefinition[];
  userTurn: UserTurn;
  cachePreference: CachePreference;
  outputSchema?: Record<string, unknown>;
};

/**
 * Cache usage reported by provider.
 * @see Design Doc §12.3
 */
export type CacheUsage = {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  cacheCreationTokens?: number;
  cacheReadTokens?: number;
  effectiveHitRate?: number;
  providerRaw?: unknown;
};

export type HermesRunResult = {
  content: string;
  toolCalls?: Array<{
    name: string;
    arguments: Record<string, unknown>;
  }>;
  usage: CacheUsage;
  finishReason: "stop" | "tool_calls" | "length" | "error";
};

export type HermesStreamEvent =
  | { type: "text_delta"; delta: string }
  | { type: "tool_call_start"; name: string }
  | { type: "tool_call_delta"; delta: string }
  | { type: "done"; result: HermesRunResult };
