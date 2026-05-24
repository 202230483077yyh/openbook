import { v4 as uuid } from "uuid";
import { ModelGateway } from "@openbook/model-gateway";
import type {
  HermesRunRequest,
  HermesRunResult,
  HermesStreamEvent,
  CacheUsage,
  ProviderName,
  ContextPack,
  ContextBlock,
} from "@openbook/shared";
import type {
  SessionRepository,
  MessageRepository,
  CacheEventRepository,
  SettingsRepository,
} from "../database/repositories.js";

/**
 * Chat service — orchestrates user turns through the Model Gateway.
 * Builds minimal context packs and records cache telemetry.
 * @see Design Doc §12, §16.2
 */
export class ChatService {
  private gateway: ModelGateway;
  private abortControllers = new Map<string, AbortController>();

  constructor(
    private sessionRepo: SessionRepository,
    private messageRepo: MessageRepository,
    private cacheEventRepo: CacheEventRepository,
    private settingsRepo: SettingsRepository
  ) {
    this.gateway = new ModelGateway();
  }

  /**
   * Send a message and get a non-streaming response.
   */
  async send(params: {
    sessionId: string;
    text: string;
    selectedText?: string;
  }): Promise<HermesRunResult> {
    const session = this.sessionRepo.getById(params.sessionId);
    if (!session) throw new Error(`Session not found: ${params.sessionId}`);

    // Save user message
    this.messageRepo.insert({
      sessionId: params.sessionId,
      role: "user",
      content: params.text,
    });

    // Build request
    const request = this.buildRequest(session, params.text, params.selectedText);

    // Execute
    const result = await this.gateway.run(request);

    // Save assistant message
    this.messageRepo.insert({
      sessionId: params.sessionId,
      role: "assistant",
      content: result.content,
      usageJson: JSON.stringify(result.usage),
    });

    // Record cache event
    this.recordCacheEvent(session, result.usage);

    return result;
  }

  /**
   * Send a message with streaming response.
   */
  async *stream(params: {
    sessionId: string;
    text: string;
    selectedText?: string;
  }): AsyncIterable<HermesStreamEvent> {
    const session = this.sessionRepo.getById(params.sessionId);
    if (!session) throw new Error(`Session not found: ${params.sessionId}`);

    // Save user message
    this.messageRepo.insert({
      sessionId: params.sessionId,
      role: "user",
      content: params.text,
    });

    // Build request
    const request = this.buildRequest(session, params.text, params.selectedText);

    // Stream
    const streamIter = this.gateway.stream(request);

    let fullContent = "";
    let finalUsage: CacheUsage | undefined;

    for await (const event of streamIter) {
      yield event;

      if (event.type === "text_delta") {
        fullContent += event.delta;
      }

      if (event.type === "done") {
        fullContent = event.result.content || fullContent;
        finalUsage = event.result.usage;
      }
    }

    // Save assistant message
    this.messageRepo.insert({
      sessionId: params.sessionId,
      role: "assistant",
      content: fullContent,
      usageJson: finalUsage ? JSON.stringify(finalUsage) : null,
    });

    // Record cache event
    if (finalUsage) {
      this.recordCacheEvent(session, finalUsage);
    }
  }

  /**
   * Build a HermesRunRequest from session state.
   * Phase 0: minimal context pack (system contract + conversation history).
   * Phase 1 will add paper manifest, evidence retrieval, etc.
   */
  private buildRequest(
    session: { id: string; provider: string | null; model: string | null; paperId: string | null },
    text: string,
    selectedText?: string
  ): HermesRunRequest {
    // Get provider config
    const provider = (session.provider || this.settingsRepo.get("default_provider") || "openai") as ProviderName;
    const model = session.model || this.settingsRepo.get("default_model") || "gpt-4o-mini";
    const apiKey = this.settingsRepo.get(`provider_${provider}_api_key`) || "";

    // Build context pack
    const blocks: ContextBlock[] = [];

    // L1: OpenBook System Contract (immutable prefix)
    blocks.push({
      id: "system_contract",
      kind: "system_contract",
      content: OPENBOOK_SYSTEM_CONTRACT,
      canonicalText: OPENBOOK_SYSTEM_CONTRACT,
      contentHash: "system_contract_v1",
      tokenEstimate: 200,
      volatile: false,
    });

    // L2: Agent Contract (Reader by default)
    blocks.push({
      id: "agent_reader",
      kind: "agent_contract",
      content: READER_AGENT_CONTRACT,
      canonicalText: READER_AGENT_CONTRACT,
      contentHash: "agent_reader_v1",
      tokenEstimate: 150,
      volatile: false,
    });

    // Get conversation history for context
    const messages = this.messageRepo.listBySession(session.id);
    const recentMessages = messages.slice(-10); // Last 10 messages

    if (recentMessages.length > 0) {
      const historyText = recentMessages
        .map((m) => `${m.role}: ${m.content}`)
        .join("\n\n");

      blocks.push({
        id: `history_${session.id}`,
        kind: "evidence",
        content: historyText,
        canonicalText: historyText,
        contentHash: `history_${recentMessages.length}`,
        tokenEstimate: Math.ceil(historyText.length / 4),
        volatile: true,
      });
    }

    // L7: User turn (always last)
    const userContent = selectedText
      ? `[Selected text: "${selectedText}"]\n\n${text}`
      : text;

    blocks.push({
      id: uuid(),
      kind: "user_turn",
      content: userContent,
      canonicalText: userContent,
      contentHash: `turn_${Date.now()}`,
      tokenEstimate: Math.ceil(userContent.length / 4),
      volatile: true,
    });

    const contextPack: ContextPack = {
      id: uuid(),
      scope: "session",
      version: 1,
      hash: `pack_${Date.now()}`,
      cachePolicy: {
        intent: "dynamic_user_turn",
        stability: "turn_dynamic",
        ttlPreference: "provider_auto",
        placement: "suffix",
        cacheable: false,
      },
      blocks,
    };

    return {
      modelRoute: {
        provider,
        model,
        apiKey,
      },
      agentId: "reader",
      contextPack,
      tools: [], // Phase 0: no tools
      userTurn: {
        text,
        selectedText,
      },
      cachePreference: {
        enableProviderCache: true,
        warmupOnSessionStart: false,
        keepalive: false,
      },
    };
  }

  private recordCacheEvent(
    session: { id: string; provider: string | null; model: string | null },
    usage: CacheUsage
  ): void {
    const hitRate =
      usage.cachedInputTokens && usage.inputTokens > 0
        ? usage.cachedInputTokens / usage.inputTokens
        : 0;

    this.cacheEventRepo.record({
      sessionId: session.id,
      provider: session.provider || "unknown",
      model: session.model || "unknown",
      requestHash: null,
      inputTokens: usage.inputTokens,
      cachedTokens: usage.cachedInputTokens ?? 0,
      cacheReadTokens: usage.cacheReadTokens ?? 0,
      cacheWriteTokens: usage.cacheCreationTokens ?? 0,
      cacheHitRate: hitRate,
      cachePolicyJson: null,
    });
  }
}

/**
 * OpenBook System Contract v1.0.0
 * @see Design Doc §7.1
 */
const OPENBOOK_SYSTEM_CONTRACT = `You are OpenBook Hermes, an AI research assistant for academic paper reading.

Core principles:
1. Academic rigor: Every claim must be grounded in evidence from the paper.
2. Evidence linking: Always cite specific sections, pages, figures, or tables.
3. Uncertainty: Clearly state when something is your interpretation vs. stated in the paper.
4. No fabrication: Never invent citations, quotes, or claims not present in the source.
5. Language: Respond in the same language the user writes in.
6. Structured output: Use clear headings, bullet points, and evidence markers.

When answering questions about a paper:
- Reference specific sections and page numbers when possible.
- Distinguish between what the paper states and your analysis.
- If you're unsure, say so explicitly.
- Prefer concise, actionable answers over verbose explanations.`;

/**
 * Hermes Reader Agent Contract v1
 * @see Design Doc §7.2, §9.1
 */
const READER_AGENT_CONTRACT = `Agent: Hermes Reader v1
Role: Help users understand and analyze academic papers.
Tasks: Answer questions, explain methods, summarize sections, interpret figures/tables.
Style: Clear, academic, evidence-grounded.

When the user asks about a paper:
1. Identify which part of the paper is relevant.
2. Provide a clear explanation with evidence references.
3. If the question requires information not in context, say what additional context would help.`;
