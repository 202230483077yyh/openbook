import OpenAI from "openai";
import type {
  HermesRunRequest,
  HermesRunResult,
  HermesStreamEvent,
  CacheUsage,
} from "@openbook/shared";
import type { ProviderAdapter } from "./adapter.js";

/**
 * OpenAI Provider Adapter.
 *
 * Prompt ordering strategy for cache maximization:
 *  1. Tool schemas (stable, large) — in `tools`
 *  2. System contract + agent contract + paper manifest — in `system` message
 *  3. Session summary — in early user/assistant messages
 *  4. Retrieved evidence — in later messages
 *  5. User turn — last message
 *
 * OpenAI auto-caches matching prompt prefixes.
 * @see Design Doc §3.1, §12
 */
export class OpenAIAdapter implements ProviderAdapter {
  readonly provider = "openai";

  private getClient(req: HermesRunRequest): OpenAI {
    return new OpenAI({
      apiKey: req.modelRoute.apiKey,
      baseURL: req.modelRoute.baseUrl,
    });
  }

  compile(req: HermesRunRequest): OpenAI.Chat.ChatCompletionCreateParams {
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];

    // Assemble system message from stable blocks (L0-L5)
    // Order: system_contract -> agent_contract -> paper_manifest -> section_outline
    const systemParts: string[] = [];
    const evidenceParts: string[] = [];
    let userText = "";

    for (const block of req.contextPack.blocks) {
      switch (block.kind) {
        case "system_contract":
        case "agent_contract":
        case "paper_manifest":
        case "section_outline":
          systemParts.push(block.canonicalText);
          break;
        case "evidence":
          evidenceParts.push(block.canonicalText);
          break;
        case "user_turn":
          userText = block.canonicalText;
          break;
      }
    }

    // System message: stable prefix
    if (systemParts.length > 0) {
      messages.push({
        role: "system",
        content: systemParts.join("\n\n---\n\n"),
      });
    }

    // Evidence as assistant/user context (mid-context)
    if (evidenceParts.length > 0) {
      messages.push({
        role: "user",
        content: `[Retrieved Evidence]\n\n${evidenceParts.join("\n\n")}`,
      });
    }

    // User turn: dynamic, at the end
    messages.push({
      role: "user",
      content: userText || req.userTurn.text,
    });

    // Compile tools
    const tools: OpenAI.Chat.ChatCompletionTool[] = req.tools.map((t) => ({
      type: "function" as const,
      function: {
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      },
    }));

    return {
      model: req.modelRoute.model,
      messages,
      tools: tools.length > 0 ? tools : undefined,
      stream: false,
    };
  }

  async run(req: HermesRunRequest): Promise<HermesRunResult> {
    const client = this.getClient(req);
    const params = this.compile(req) as OpenAI.Chat.ChatCompletionCreateParams & { stream: false };

    const response = await client.chat.completions.create(params);

    const choice = response.choices[0];
    if (!choice) {
      throw new Error("No response choice from OpenAI");
    }

    const toolCalls = choice.message.tool_calls?.map((tc) => ({
      name: tc.function.name,
      arguments: JSON.parse(tc.function.arguments) as Record<string, unknown>,
    }));

    const usage = this.parseUsage(response);

    return {
      content: choice.message.content ?? "",
      toolCalls,
      usage,
      finishReason: this.mapFinishReason(choice.finish_reason),
    };
  }

  async *stream(req: HermesRunRequest): AsyncIterable<HermesStreamEvent> {
    const client = this.getClient(req);
    const params = this.compile(req);

    const stream = await client.chat.completions.create({
      ...params,
      stream: true,
      stream_options: { include_usage: true },
    });

    let fullContent = "";
    let lastUsage: CacheUsage | undefined;

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta;

      if (delta?.content) {
        fullContent += delta.content;
        yield { type: "text_delta", delta: delta.content };
      }

      if (delta?.tool_calls) {
        for (const tc of delta.tool_calls) {
          if (tc.function?.name) {
            yield { type: "tool_call_start", name: tc.function.name };
          }
          if (tc.function?.arguments) {
            yield { type: "tool_call_delta", delta: tc.function.arguments };
          }
        }
      }

      // Capture usage from the final chunk
      if (chunk.usage) {
        lastUsage = {
          inputTokens: chunk.usage.prompt_tokens,
          outputTokens: chunk.usage.completion_tokens,
          cachedInputTokens: (chunk.usage as Record<string, unknown>).prompt_tokens_details
            ? ((chunk.usage as Record<string, unknown>).prompt_tokens_details as Record<string, number>).cached_tokens
            : undefined,
        };
      }
    }

    yield {
      type: "done",
      result: {
        content: fullContent,
        usage: lastUsage ?? {
          inputTokens: 0,
          outputTokens: 0,
        },
        finishReason: "stop",
      },
    };
  }

  parseUsage(raw: unknown): CacheUsage {
    const response = raw as OpenAI.Chat.ChatCompletion;
    const usage = response.usage;

    if (!usage) {
      return { inputTokens: 0, outputTokens: 0 };
    }

    // Extract cached_tokens from prompt_tokens_details
    const details = (usage as Record<string, unknown>).prompt_tokens_details as
      | Record<string, number>
      | undefined;
    const cachedTokens = details?.cached_tokens;

    return {
      inputTokens: usage.prompt_tokens,
      outputTokens: usage.completion_tokens,
      cachedInputTokens: cachedTokens,
      effectiveHitRate: cachedTokens && usage.prompt_tokens > 0
        ? cachedTokens / usage.prompt_tokens
        : undefined,
      providerRaw: usage,
    };
  }

  supportsExplicitCacheControl(): boolean {
    return false; // OpenAI uses automatic prefix caching
  }

  supportsCachedTokenAccounting(): boolean {
    return true; // OpenAI reports cached_tokens
  }

  private mapFinishReason(reason: string | null): HermesRunResult["finishReason"] {
    switch (reason) {
      case "stop":
        return "stop";
      case "tool_calls":
        return "tool_calls";
      case "length":
        return "length";
      default:
        return "stop";
    }
  }
}
