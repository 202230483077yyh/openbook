import { useState, useRef, useEffect } from "react";
import { useAppStore } from "../stores/app-store";
import { Send, Loader2, Zap } from "lucide-react";

export function ChatPanel() {
  const {
    messages,
    isStreaming,
    streamingContent,
    sendMessage,
    currentSession,
  } = useAppStore();

  const [input, setInput] = useState("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isStreaming || !currentSession) return;

    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
    await sendMessage(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Auto-resize textarea
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    const textarea = e.target;
    textarea.style.height = "auto";
    textarea.style.height = Math.min(textarea.scrollHeight, 200) + "px";
  };

  return (
    <div className="h-full flex flex-col">
      {/* Header */}
      <div className="px-4 py-3 border-b flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Zap size={16} className="text-primary-500" />
          <span className="font-medium text-sm">Hermes Reader</span>
        </div>
        {currentSession && (
          <span className="text-xs text-gray-400">
            {currentSession.cacheMode === "deep_reading"
              ? "Deep Reading"
              : "Quick Ask"}
          </span>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && !isStreaming && (
          <div className="text-center py-12">
            <Zap size={32} className="mx-auto mb-3 text-gray-300 dark:text-gray-600" />
            <p className="text-sm text-gray-500 dark:text-gray-400">
              Ask me about this paper
            </p>
            <div className="mt-4 space-y-2">
              {[
                "What are the main contributions?",
                "Explain the methodology",
                "What are the key results?",
                "What are the limitations?",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => {
                    setInput(suggestion);
                    textareaRef.current?.focus();
                  }}
                  className="block w-full text-left px-3 py-2 text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                msg.role === "user"
                  ? "bg-primary-600 text-white"
                  : "bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-gray-100"
              }`}
            >
              <div className="whitespace-pre-wrap">{msg.content}</div>
              {msg.role === "assistant" && msg.usageJson && (
                <div className="mt-2 pt-2 border-t border-gray-200 dark:border-gray-700">
                  <UsageBadge usageJson={msg.usageJson} />
                </div>
              )}
            </div>
          </div>
        ))}

        {/* Streaming content */}
        {isStreaming && streamingContent && (
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed bg-gray-100 dark:bg-gray-800">
              <div className="whitespace-pre-wrap">{streamingContent}</div>
              <span className="inline-block w-1.5 h-4 bg-primary-500 animate-pulse ml-0.5" />
            </div>
          </div>
        )}

        {isStreaming && !streamingContent && (
          <div className="flex justify-start">
            <div className="rounded-2xl px-4 py-2.5 bg-gray-100 dark:bg-gray-800">
              <Loader2 size={16} className="animate-spin text-gray-400" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="border-t p-3 shrink-0">
        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder="Ask about this paper..."
            rows={1}
            className="flex-1 resize-none rounded-xl border px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white dark:bg-gray-800 dark:border-gray-700 max-h-[200px]"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isStreaming || !currentSession}
            className="p-2.5 rounded-xl bg-primary-600 text-white hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
          >
            {isStreaming ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Send size={16} />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

function UsageBadge({ usageJson }: { usageJson: string }) {
  try {
    const usage = JSON.parse(usageJson);
    const hitRate = usage.effectiveHitRate
      ? `${(usage.effectiveHitRate * 100).toFixed(0)}%`
      : null;

    return (
      <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
        <span>{usage.inputTokens} in</span>
        <span>{usage.outputTokens} out</span>
        {hitRate && (
          <span className="text-green-600 dark:text-green-400">
            Cache: {hitRate}
          </span>
        )}
      </div>
    );
  } catch {
    return null;
  }
}
