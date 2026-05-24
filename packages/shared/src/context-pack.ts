import type { CachePolicy } from "./cache.js";

/**
 * Context Block — a single logical block within a Context Pack.
 * @see Design Doc §6.4
 */
export type ContextBlockKind =
  | "system_contract"
  | "agent_contract"
  | "tool_schema"
  | "paper_manifest"
  | "section_outline"
  | "evidence"
  | "user_turn";

export type ContextBlock = {
  id: string;
  kind: ContextBlockKind;
  content: unknown;
  canonicalText: string;
  contentHash: string;
  tokenEstimate: number;
  volatile: boolean;
};

/**
 * Context Pack — a structured, hashable, cacheable prompt bundle.
 * @see Design Doc §6.4
 */
export type ContextPack = {
  id: string;
  scope: "workspace" | "paper" | "session" | "turn";
  version: number;
  hash: string;
  cachePolicy: CachePolicy;
  blocks: ContextBlock[];
};
