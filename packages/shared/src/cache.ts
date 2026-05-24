/**
 * Cache Intent — describes the semantic role of a prompt segment.
 * @see Design Doc §3.3
 */
export type CacheIntent =
  | "static_system"
  | "tool_schema"
  | "workspace_manifest"
  | "paper_manifest"
  | "paper_structure"
  | "conversation_summary"
  | "retrieval_context"
  | "dynamic_user_turn"
  | "tool_result";

/**
 * Stability level of a prompt segment.
 *  - immutable: never changes within a session (e.g. system contract)
 *  - session_stable: stable for the duration of a reading session
 *  - turn_dynamic: changes every turn
 */
export type Stability = "immutable" | "session_stable" | "turn_dynamic";

/**
 * Cache Policy attached to every context block / prompt segment.
 * @see Design Doc §3.3
 */
export type CachePolicy = {
  intent: CacheIntent;
  stability: Stability;
  ttlPreference: "none" | "5m" | "1h" | "provider_auto";
  placement: "prefix" | "mid_context" | "suffix";
  cacheable: boolean;
};
