/**
 * Cache event for telemetry / observability.
 * @see Design Doc §11.1, §14
 */
export type CacheEvent = {
  id: string;
  sessionId: string | null;
  provider: string;
  model: string;
  requestHash: string | null;
  inputTokens: number;
  cachedTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  cacheHitRate: number;
  cachePolicyJson: string | null;
  createdAt: string;
};

/**
 * Cache miss reason classification.
 * @see Design Doc §14.3
 */
export type CacheMissReason =
  | "MODEL_CHANGED"
  | "PROVIDER_CHANGED"
  | "SYSTEM_PROMPT_VERSION_CHANGED"
  | "TOOL_SCHEMA_CHANGED"
  | "PAPER_MANIFEST_CHANGED"
  | "SESSION_SUMMARY_COMPACTED"
  | "EVIDENCE_REORDERED"
  | "TTL_EXPIRED"
  | "CONTEXT_TOO_SMALL"
  | "USER_FORCED_REFRESH"
  | "UNKNOWN_PROVIDER_BEHAVIOR";

/**
 * Cache entry metadata.
 * @see Design Doc §11.2
 */
export type CacheEntry = {
  key: string;
  cacheType: string;
  scope: string;
  contentHash: string;
  valueRef: string | null;
  tokenCount: number | null;
  createdAt: string;
  lastHitAt: string | null;
  hitCount: number;
  expiresAt: string | null;
  version: string | null;
};
