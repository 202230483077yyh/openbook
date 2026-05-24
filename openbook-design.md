# OpenBook 技术设计方案

版本：v0.1  
日期：2026-05-10  
目标平台：macOS / Windows / Linux  
产品形态：类似 Codex Desktop、Claude Code Desktop 的本地优先 AI 学术阅读工作台

---

## 1. 一句话定义

OpenBook 是一个面向学术论文阅读与研究沉淀的 AI 原生桌面工作台。Hermes 是它的本地运行时与多代理引擎，负责论文解析、上下文组织、工具调用、模型路由、缓存命中、证据回链和研究记忆。

OpenBook 的核心原则不是“尽可能把所有上下文塞给模型”，而是：

> 让 80% 以上的高价值上下文以稳定、可复用、可缓存的方式进入模型；让每一次用户追问只携带最小动态增量。

---

## 2. 设计目标

### 2.1 产品目标

1. 像 Codex Desktop / Claude Code Desktop 一样，本地运行，深度理解用户的项目和工作区。
2. 支持 macOS、Windows、Linux。
3. 支持 PDF、Zotero、BibTeX、Markdown、LaTeX、代码仓库、数据文件等研究材料。
4. 支持多模型：OpenAI、Anthropic、Gemini、Ollama、LM Studio、vLLM、OpenRouter。
5. 默认 local-first，论文、笔记、索引、缓存、会话历史优先保存在本地。
6. 对每个 AI 结论提供证据回链：页码、段落、bbox、figure/table、引用上下文。
7. 将高缓存命中率作为底层架构目标，而不是 API 调用优化。

### 2.2 工程目标

1. 降低 token 成本。
2. 降低首 token 延迟。
3. 提高长会话稳定性。
4. 降低上下文漂移。
5. 支持任务中断、恢复、重放、审计。
6. 支持模型供应商差异化缓存策略。
7. 对缓存命中率、缓存写入成本、缓存失效原因进行可观测化。

---

## 3. 官方缓存能力基线

### 3.1 OpenAI Prompt Caching

OpenAI 的 prompt caching 会自动作用于重复的 prompt 前缀；官方文档说明，响应用量中会暴露 `cached_tokens` 字段，用来观察 prompt tokens 中有多少命中了缓存。

OpenBook 设计含义：

1. 把稳定内容放在 prompt 最前面。
2. 尽量保持系统提示词、工具定义、项目说明、论文结构上下文的字节级稳定。
3. 把用户最新问题、临时检索结果、工具返回值放在末尾。
4. 每次请求记录 `cached_tokens / input_tokens`。

参考：[OpenAI Prompt Caching](https://platform.openai.com/docs/guides/prompt-caching/overview)

### 3.2 Anthropic / Claude Prompt Caching

Anthropic 支持显式 `cache_control` 断点。官方文档说明 cache 命中需要被缓存片段完全一致，默认 ephemeral cache 通常为 5 分钟，并支持 1 小时 TTL 选项。Anthropic 的缓存可用于 system、tools、messages 等 block。

OpenBook 设计含义：

1. 对 Claude 系模型使用显式 cache breakpoint。
2. 将稳定大块内容拆为多个 cacheable blocks。
3. 区分 5 分钟交互缓存与 1 小时深度阅读缓存。
4. 对长任务加入 session heartbeat / cache warmer。

参考：[Anthropic Prompt Caching](https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching)

### 3.3 设计抽象

不要在业务代码里直接写“OpenAI 缓存策略”或“Claude 缓存策略”。Hermes 应提供统一抽象：

```ts
type CacheIntent =
  | "static_system"
  | "tool_schema"
  | "workspace_manifest"
  | "paper_manifest"
  | "paper_structure"
  | "conversation_summary"
  | "retrieval_context"
  | "dynamic_user_turn"
  | "tool_result";

type CachePolicy = {
  intent: CacheIntent;
  stability: "immutable" | "session_stable" | "turn_dynamic";
  ttlPreference: "none" | "5m" | "1h" | "provider_auto";
  placement: "prefix" | "mid_context" | "suffix";
  cacheable: boolean;
};
```

模型适配器负责把这个抽象编译成不同供应商的请求格式。

---

## 4. 总体架构

```mermaid
flowchart TD
  UI["OpenBook Desktop UI<br/>Electron + React + PDF.js"] --> Main["Electron Main Process"]
  Main --> Hermes["Hermes Core<br/>Local Runtime"]

  Hermes --> Router["Model Gateway<br/>OpenAI / Claude / Gemini / Ollama"]
  Hermes --> Cache["Hermes Cache Fabric"]
  Hermes --> Tools["Tool Runtime<br/>FS / Zotero / Browser / Terminal / MCP"]
  Hermes --> Paper["Paper Pipeline<br/>GROBID / OCR / PDF Parser"]
  Hermes --> DB["Local Data Layer<br/>SQLite / FTS5 / LanceDB"]

  Cache --> ProviderCache["Provider Prompt Cache"]
  Cache --> LocalPrompt["Local Prompt Segment Cache"]
  Cache --> Retrieval["Retrieval Result Cache"]
  Cache --> Response["Semantic Response Cache"]
  Cache --> Artifact["Artifact Cache"]
```

### 4.1 桌面层

推荐第一版使用 Electron：

1. 跨 macOS、Windows、Linux 最成熟。
2. PDF.js、编辑器、图谱、WebView、拖拽文件、多窗口生态稳定。
3. 类 Codex Desktop / Claude Code Desktop 的复杂交互更容易落地。

技术栈：

```text
Electron
React
TypeScript
Vite
PDF.js
Tiptap / ProseMirror
React Flow
TanStack Query
Zustand
Tailwind CSS or shadcn/ui
```

### 4.2 Hermes Core

Hermes Core 是本地运行时，建议由三部分组成：

```text
Electron Main Process
  负责窗口、权限、IPC、系统集成

Rust openbook-core
  负责文件索引、任务队列、缓存目录、权限沙箱、跨平台能力

Python openbook-paper-worker
  负责 PDF 解析、GROBID、OCR、图表抽取、embedding pipeline
```

### 4.3 本地数据层

```text
SQLite
  paper metadata
  users/settings
  sessions
  messages
  notes
  citations
  cache metadata

SQLite FTS5
  paper text
  notes
  extracted claims
  figure captions
  citation contexts

LanceDB
  local vector index
  paragraph embeddings
  figure/table embeddings
  note embeddings
  response semantic cache embeddings

Object Storage
  PDFs
  page images
  OCR outputs
  exported artifacts
```

---

## 5. Cache-First 核心思想

### 5.1 上下文分层

OpenBook 的每次模型调用都应该由多个层组成：

```text
L0 Provider / Model Contract
  模型规范、输出格式、工具调用协议

L1 OpenBook Product Contract
  OpenBook 的回答原则、证据要求、安全要求、阅读风格

L2 Hermes Agent Contract
  当前 agent 的角色、任务边界、输出 schema

L3 Workspace Manifest
  用户研究库概况、collection、偏好、术语表、研究方向

L4 Paper Manifest
  当前论文 metadata、章节树、figure/table 清单、引用清单

L5 Session Memory
  当前阅读会话摘要、已确认事实、用户目标

L6 Retrieved Evidence
  本轮检索到的段落、图表、引用上下文

L7 Dynamic Turn
  用户最新问题、选择的文本、光标位置、UI 状态
```

缓存命中率的关键：L0-L5 尽可能稳定，L6-L7 才动态变化。

### 5.2 Prompt 排列原则

永远遵守：

```text
稳定、大、可复用内容放前面
半稳定内容放中间
动态、小、一次性内容放后面
```

推荐顺序：

```text
1. Tool schemas
2. OpenBook system contract
3. Hermes agent contract
4. Output schemas
5. Workspace manifest
6. Paper manifest
7. Session memory summary
8. Retrieved evidence
9. User turn
10. Tool results
```

注意：有些供应商请求结构会固定为 tools、system、messages。Hermes Model Gateway 要在供应商约束内最大化稳定前缀。

### 5.3 字节级稳定

缓存命中通常要求 prompt 前缀完全一致或高度一致。以下行为会破坏缓存：

1. 每次生成随机 ID。
2. 每次插入当前时间。
3. JSON key 顺序不稳定。
4. 数组顺序不稳定。
5. 浮点数格式不稳定。
6. 工具 schema 动态增减。
7. 把动态工具结果放在稳定系统提示词前面。
8. 把“最近打开页面”“当前鼠标位置”等 UI 状态塞进前缀。

Hermes 必须提供 canonical serialization：

```ts
type CanonicalSerializeOptions = {
  sortKeys: true;
  stableArrayOrder: true;
  omitNulls: true;
  fixedFloatPrecision: number;
  normalizeWhitespace: true;
  stripVolatileFields: true;
};
```

---

## 6. Hermes Cache Fabric

Hermes Cache Fabric 是 OpenBook 的统一缓存层。

### 6.1 缓存类型总览

| 层级 | 名称 | 作用 | 命中目标 |
|---|---|---|---|
| C1 | Provider Prompt Cache | 命中模型供应商 KV / prompt cache | 降低输入成本与延迟 |
| C2 | Local Prompt Segment Cache | 本地复用稳定 prompt 片段 | 防止重复序列化与漂移 |
| C3 | Context Pack Cache | 复用论文/工作区上下文包 | 稳定前缀 |
| C4 | Retrieval Cache | 缓存 query -> evidence set | 降低检索延迟 |
| C5 | Embedding Cache | 缓存 text hash -> embedding | 降低 embedding 成本 |
| C6 | Parse Cache | 缓存 PDF hash -> parsed structure | 避免重复解析 |
| C7 | Artifact Cache | 缓存阅读报告、claim 表、矩阵 | 支持增量更新 |
| C8 | Semantic Response Cache | 相似问题复用回答草稿 | 降低重复问答成本 |
| C9 | Tool Result Cache | 缓存稳定工具结果 | 减少上下文变动 |

### 6.2 Provider Prompt Cache

这是模型供应商侧缓存。OpenBook 无法直接控制其内部实现，但可以控制请求形状。

设计策略：

1. 对 OpenAI：最大化稳定前缀，记录 `cached_tokens`。
2. 对 Claude：插入 cache breakpoints，区分 system/tools/paper/session。
3. 对 Gemini：通过模型适配器预留 context caching 能力。
4. 对本地模型：如果后端支持 prefix/KV cache，则使用 session-pinned worker。

请求编译器接口：

```ts
interface PromptCompiler {
  compile(input: HermesContext): ProviderRequest;
  estimateCacheability(input: HermesContext): CacheEstimate;
  extractUsage(response: ProviderResponse): CacheUsage;
}
```

### 6.3 Local Prompt Segment Cache

用于缓存稳定 prompt 片段的规范化文本。

示例 key：

```text
prompt_segment:v1:{model_family}:{segment_type}:{content_hash}
```

可缓存片段：

1. OpenBook system contract。
2. Hermes agent contract。
3. tool schemas。
4. output JSON schema。
5. paper manifest。
6. workspace manifest。
7. session summary。

### 6.4 Context Pack Cache

Context Pack 是进入模型前的“上下文包”。它不是简单字符串，而是结构化对象。

```ts
type ContextPack = {
  id: string;
  scope: "workspace" | "paper" | "session" | "turn";
  version: number;
  hash: string;
  cachePolicy: CachePolicy;
  blocks: ContextBlock[];
};

type ContextBlock = {
  id: string;
  kind:
    | "system_contract"
    | "agent_contract"
    | "tool_schema"
    | "paper_manifest"
    | "section_outline"
    | "evidence"
    | "user_turn";
  content: unknown;
  canonicalText: string;
  contentHash: string;
  tokenEstimate: number;
  volatile: boolean;
};
```

Context Pack 的作用：

1. 让 prompt 构造可测试。
2. 让缓存命中率可预测。
3. 让 agent 之间共享稳定上下文。
4. 让每次请求可重放。

### 6.5 Retrieval Cache

论文问答往往有大量重复问题：

1. “这篇论文的贡献是什么？”
2. “方法部分讲了什么？”
3. “实验设置是什么？”
4. “有哪些局限？”
5. “figure 3 怎么理解？”

Retrieval Cache 缓存检索结果：

```text
retrieval:v1:{paper_id}:{query_intent}:{normalized_query_hash}:{index_version}
```

命中后直接返回 evidence set，而不是重新向量检索和 rerank。

### 6.6 Embedding Cache

所有 embedding 以文本 hash 为 key：

```text
embedding:v1:{embedding_model}:{text_hash}
```

注意：

1. 对 paragraph、caption、note、claim 都做 embedding cache。
2. 任何文本规范化规则变化必须 bump version。
3. 对 OCR 文本，hash 应包含 OCR engine/version。

### 6.7 Parse Cache

PDF 解析成本高，必须强缓存。

```text
parse:v1:{pdf_sha256}:{parser_name}:{parser_version}:{settings_hash}
```

缓存内容：

1. PDF metadata。
2. page text。
3. page bbox。
4. section tree。
5. references。
6. citation contexts。
7. figures/tables。
8. OCR result。

### 6.8 Semantic Response Cache

可选，但对高频问题很有价值。它不是直接把旧回答原样返回，而是作为草稿或证据复用。

策略：

1. 对同一 paper 内的相似 query，复用 answer plan。
2. 对同一 collection 内的相似 query，复用 retrieval strategy。
3. 对不同用户默认不共享语义响应缓存。
4. 所有响应缓存必须附带 source evidence hash。

命中条件：

```text
same_paper == true
query_similarity >= 0.92
evidence_hash unchanged
agent_id same
output_schema_version same
```

---

## 7. Prompt 结构设计

### 7.1 OpenBook System Contract

稳定、少变、放在最前。

内容包括：

1. OpenBook 的身份。
2. 学术严谨性要求。
3. 证据回链要求。
4. 不确定性表达规则。
5. 禁止编造引用。
6. 输出语言偏好。
7. 工具使用规则。

版本化：

```text
openbook_system_contract:v1.0.0
```

不要每次把用户偏好直接拼进 system contract。用户偏好应单独作为 session/user profile block。

### 7.2 Hermes Agent Contract

每个 agent 的 role 和 output schema 要稳定。

示例：

```text
hermes_agent:reader:v1
hermes_agent:critic:v1
hermes_agent:reviewer:v1
hermes_agent:cartographer:v1
hermes_agent:writer:v1
hermes_agent:reproducer:v1
```

不要在 agent contract 中写入当前论文标题、当前时间、当前问题。

### 7.3 Tool Schema

工具 schema 是缓存命中的大头之一。必须稳定。

规则：

1. 默认加载最小工具集。
2. 对不同 agent 预定义工具 bundle。
3. 不要每轮动态生成工具描述。
4. 工具 schema 排序固定。
5. 工具名和参数名长期稳定。

工具 bundle 示例：

```text
reader_tools:v1
  search_paper
  jump_to_evidence
  inspect_figure
  create_note

critic_tools:v1
  search_paper
  list_claims
  inspect_experiment
  compare_baseline

librarian_tools:v1
  search_library
  import_zotero
  tag_paper
  find_related
```

### 7.4 Paper Manifest

Paper Manifest 是论文级稳定前缀。

```ts
type PaperManifest = {
  paperId: string;
  contentHash: string;
  title: string;
  authors: string[];
  year?: number;
  venue?: string;
  abstract: string;
  sectionTree: SectionNode[];
  figures: FigureRef[];
  tables: TableRef[];
  equations: EquationRef[];
  references: ReferenceRef[];
  parserVersion: string;
};
```

注意：

1. manifest 不包含所有正文。
2. manifest 只包含结构、摘要和索引线索。
3. 正文 evidence 通过检索放在后面。
4. manifest hash 不变时应高度缓存。

### 7.5 Session Summary

长对话不能无限追加。要把旧对话压缩成稳定 summary。

```ts
type SessionSummary = {
  sessionId: string;
  paperId: string;
  userGoal: string;
  confirmedFacts: Fact[];
  openQuestions: Question[];
  rejectedHypotheses: Hypothesis[];
  createdNotes: NoteRef[];
  lastCompactedAt: string;
  summaryVersion: string;
};
```

为了高缓存命中：

1. 不要每轮重写完整 summary。
2. 使用增量 event log。
3. 每 N 轮或 token 超限后 compact。
4. compact 后生成新的 stable summary block。
5. 一旦 summary block 生成，在下一次 compact 前保持完全不变。

---

## 8. 会话与缓存生命周期

### 8.1 Reading Session

用户打开一篇论文后创建 reading session。

```text
session starts
  build workspace context pack
  build paper context pack
  warm provider prompt cache
  create session summary block
  pin model/provider route
```

### 8.2 Cache Warmup

打开论文后可以后台预热：

1. system contract + agent contract + tool schema。
2. paper manifest。
3. section outline。
4. 用户研究偏好。

Warmup 不一定要生成可见回答，可以做一个低输出 token 的 no-op / readiness call，或等待用户首次提问时完成写入。

注意：是否 warmup 要看供应商价格。对于显式 cache write 计费较高的模型，只有当用户进入深度阅读状态时才值得 warm。

### 8.3 Cache Keepalive

对短 TTL 缓存，长任务中容易过期。Hermes 可设计 keepalive：

1. 用户仍在同一论文页面。
2. 最近有交互。
3. 当前 provider 支持缓存续期。
4. 预估节省大于 keepalive 成本。

Keepalive 不应默认粗暴开启。应由 cost model 判断：

```text
expected_savings =
  expected_future_cached_tokens * discount_rate
  - keepalive_input_cost
  - keepalive_output_cost
```

### 8.4 Session Pinning

为了缓存命中，应尽量保持：

1. 同一阅读 session 使用同一 provider。
2. 同一 agent 使用同一模型族。
3. 深度任务不要频繁切模型。
4. 切模型时重建 context pack。

用户可以手动切换模型，但 UI 要提示：

```text
切换模型会降低本会话的缓存命中率，并可能增加首次响应成本。
```

---

## 9. Agent 设计

### 9.1 Agent 列表

| Agent | 任务 | 缓存特点 |
|---|---|---|
| Hermes Reader | 解释论文、回答问题 | 高复用 paper manifest |
| Hermes Critic | 找假设、漏洞、局限 | 高复用 critic rubric |
| Hermes Reviewer | 模拟审稿 | 高复用 review schema |
| Hermes Cartographer | 概念图、引用图 | 高复用 graph schema |
| Hermes Librarian | 文献库管理 | 高复用 workspace manifest |
| Hermes Writer | 笔记、综述、Related Work | 高复用 writing style |
| Hermes Reproducer | 复现路线、代码/数据提取 | 高复用 reproduction checklist |

### 9.2 Agent Context Template

每个 agent 的上下文结构固定：

```text
[Tool Schemas: fixed]
[OpenBook System Contract: fixed]
[Hermes Agent Contract: fixed per agent]
[Output Schema: fixed per task type]
[Workspace Manifest: stable]
[Paper Manifest: stable]
[Session Summary: stable until compact]
[Retrieved Evidence: dynamic]
[User Turn: dynamic]
```

### 9.3 Multi-Agent 不要互相污染缓存

错误做法：

```text
Reader 的完整对话历史直接塞给 Critic
Critic 的完整输出直接塞给 Writer
```

正确做法：

```text
Agent 输出 artifact
Artifact 被结构化存储
下一个 agent 只读取 artifact manifest 或必要 evidence
```

Artifact 示例：

```ts
type ClaimMapArtifact = {
  id: string;
  paperId: string;
  agentId: "critic";
  schemaVersion: "claim_map:v1";
  claims: Claim[];
  evidenceRefs: EvidenceRef[];
  contentHash: string;
};
```

---

## 10. RAG 与高缓存命中

### 10.1 不要把全文放进 prompt

全文进入 prompt 会导致：

1. 成本高。
2. 缓存写入重。
3. 动态截断导致缓存不稳定。
4. 多轮对话越来越难命中。

正确策略：

1. Paper Manifest 放前缀。
2. Retrieved Evidence 放后缀。
3. Evidence set 小而准。
4. 对常见任务生成稳定 task-specific context pack。

### 10.2 Evidence Pack

```ts
type EvidencePack = {
  queryId: string;
  paperId: string;
  retrievalIntent:
    | "summary"
    | "method"
    | "experiment"
    | "limitation"
    | "figure_explanation"
    | "claim_verification"
    | "related_work";
  evidence: EvidenceItem[];
  retrievalHash: string;
  indexVersion: string;
};
```

### 10.3 Intent-Based Retrieval

不要只用用户 query 做检索。先分类 intent：

```text
贡献总结 -> abstract + introduction + conclusion + key claims
方法解释 -> method sections + equations + algorithm blocks
实验问题 -> experiment + tables + ablation + metrics
局限性质疑 -> limitation + discussion + failure cases
图表解释 -> figure caption + surrounding paragraphs + referenced claims
```

这样 retrieval cache 命中率会显著提高，因为很多自然语言问题会归一到相同 intent。

### 10.4 Evidence Pack 稳定排序

Evidence 排序必须稳定：

```text
1. section order
2. page number
3. bbox y/x
4. paragraph id
```

如果每轮 reranker 排序微小变化，prompt cache 会被破坏。

建议：

1. rerank 只在初次 retrieval 时发生。
2. 缓存 evidence pack。
3. 后续相同 intent 复用 evidence pack。
4. 新问题只追加必要 evidence，不重排旧 evidence。

---

## 11. 数据模型

### 11.1 核心表

```sql
papers(
  id text primary key,
  sha256 text not null,
  title text,
  authors_json text,
  year integer,
  venue text,
  abstract text,
  imported_at text,
  parser_version text,
  manifest_hash text
)

paper_sections(
  id text primary key,
  paper_id text not null,
  parent_id text,
  title text,
  level integer,
  order_index integer,
  page_start integer,
  page_end integer,
  text_hash text
)

paper_chunks(
  id text primary key,
  paper_id text not null,
  section_id text,
  kind text,
  page integer,
  bbox_json text,
  text text,
  text_hash text,
  token_count integer,
  embedding_id text
)

sessions(
  id text primary key,
  paper_id text,
  workspace_id text,
  provider text,
  model text,
  started_at text,
  updated_at text,
  summary_hash text,
  cache_mode text
)

messages(
  id text primary key,
  session_id text not null,
  role text not null,
  content text,
  created_at text,
  context_pack_id text,
  usage_json text
)

context_packs(
  id text primary key,
  scope text,
  hash text,
  version integer,
  blocks_json text,
  token_estimate integer,
  created_at text
)

cache_events(
  id text primary key,
  session_id text,
  provider text,
  model text,
  request_hash text,
  input_tokens integer,
  cached_tokens integer,
  cache_read_tokens integer,
  cache_write_tokens integer,
  cache_hit_rate real,
  cache_policy_json text,
  created_at text
)
```

### 11.2 Cache Metadata

```sql
cache_entries(
  key text primary key,
  cache_type text not null,
  scope text not null,
  content_hash text not null,
  value_ref text,
  token_count integer,
  created_at text,
  last_hit_at text,
  hit_count integer default 0,
  expires_at text,
  version text
)
```

---

## 12. Model Gateway

### 12.1 统一接口

```ts
interface ModelGateway {
  run(request: HermesRunRequest): Promise<HermesRunResult>;
  stream(request: HermesRunRequest): AsyncIterable<HermesStreamEvent>;
  estimate(request: HermesRunRequest): Promise<TokenCostEstimate>;
}

type HermesRunRequest = {
  modelRoute: ModelRoute;
  agentId: string;
  contextPack: ContextPack;
  tools: ToolDefinition[];
  userTurn: UserTurn;
  cachePreference: CachePreference;
  outputSchema?: JsonSchema;
};
```

### 12.2 Provider Adapter

```ts
interface ProviderAdapter {
  provider: "openai" | "anthropic" | "gemini" | "ollama" | "vllm";
  compile(req: HermesRunRequest): unknown;
  parseUsage(raw: unknown): CacheUsage;
  supportsExplicitCacheControl(): boolean;
  supportsCachedTokenAccounting(): boolean;
}
```

### 12.3 Cache Usage

```ts
type CacheUsage = {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  cacheCreationTokens?: number;
  cacheReadTokens?: number;
  effectiveHitRate?: number;
  providerRaw?: unknown;
};
```

### 12.4 路由策略

模型路由不能只按质量选，还要按缓存状态选。

```text
score =
  quality_score * 0.45
  + cache_warmth_score * 0.25
  + latency_score * 0.15
  + cost_score * 0.10
  + privacy_score * 0.05
```

如果当前 session 已在 Claude Sonnet 上有 warm cache，不应因为另一个模型便宜一点就切走。

---

## 13. 高缓存命中 UX 设计

### 13.1 用户不需要懂缓存，但应感知收益

UI 可以显示：

```text
Hermes context warm
Cache hit: 86%
Estimated savings: 42%
```

不要用太技术化的提示打扰用户。

### 13.2 Session 模式

提供三种模式：

```text
Quick Ask
  低预热，低成本，适合短问答

Deep Reading
  预热 paper manifest + agent contract，适合持续读一篇论文

Literature Review
  预热 workspace manifest + collection manifest，适合多论文综述
```

### 13.3 缓存友好的交互

1. 鼓励用户在同一论文内连续追问。
2. 选中文本后提问只传 selected text ref，不重复传整段全文。
3. 图表点击传 figure id，由工具取 evidence。
4. 多 agent 输出以 artifact 形式流转。
5. 用户切换论文时创建新 session，而不是污染旧 session。

---

## 14. 缓存命中指标

### 14.1 核心指标

```text
provider_prompt_cache_hit_rate =
  cached_input_tokens / input_tokens

effective_cost_saving =
  1 - actual_cost / uncached_estimated_cost

stable_prefix_ratio =
  stable_prefix_tokens / input_tokens

context_reuse_rate =
  reused_context_pack_tokens / total_context_pack_tokens

retrieval_cache_hit_rate =
  retrieval_cache_hits / retrieval_requests

embedding_cache_hit_rate =
  embedding_cache_hits / embedding_requests

parse_cache_hit_rate =
  parse_cache_hits / parse_requests
```

### 14.2 目标

MVP 目标：

```text
单篇论文连续问答：
  provider prompt cache hit rate >= 60%

Deep Reading 10 轮后：
  provider prompt cache hit rate >= 75%

常见任务模板：
  retrieval cache hit rate >= 50%

重复打开同一论文：
  parse cache hit rate >= 95%
  embedding cache hit rate >= 95%
```

成熟版本目标：

```text
单篇论文深度阅读：
  provider prompt cache hit rate >= 80%

多论文 collection 综述：
  provider prompt cache hit rate >= 65%

同一用户一周内研究同一主题：
  context pack reuse rate >= 70%
```

### 14.3 Cache Miss 原因分类

每次 cache miss 要归因：

```text
MODEL_CHANGED
PROVIDER_CHANGED
SYSTEM_PROMPT_VERSION_CHANGED
TOOL_SCHEMA_CHANGED
PAPER_MANIFEST_CHANGED
SESSION_SUMMARY_COMPACTED
EVIDENCE_REORDERED
TTL_EXPIRED
CONTEXT_TOO_SMALL
USER_FORCED_REFRESH
UNKNOWN_PROVIDER_BEHAVIOR
```

---

## 15. 安全与隐私

### 15.1 本地优先

默认本地存储：

1. PDF。
2. 解析文本。
3. embeddings。
4. notes。
5. context packs。
6. response cache。
7. cache telemetry。

### 15.2 供应商缓存隐私

不同供应商对 prompt caching、数据保留、训练使用、组织隔离的政策不同。OpenBook 应提供：

1. Provider privacy panel。
2. 每个 workspace 的模型策略。
3. 对敏感论文禁用云模型。
4. 对敏感 workspace 禁用 provider prompt cache warmup。
5. 本地模型优先模式。

### 15.3 缓存加密

本地缓存中可能包含论文全文、用户笔记、未发表 idea。

建议：

1. SQLite 使用 SQLCipher 或系统 keychain 派生密钥。
2. cache blobs 加密存储。
3. workspace 可设置 passphrase。
4. 删除论文时清理 parse/cache/embedding/artifact。

---

## 16. 典型请求流程

### 16.1 用户打开论文

```mermaid
sequenceDiagram
  participant U as User
  participant UI as Desktop UI
  participant H as Hermes Core
  participant P as Paper Pipeline
  participant C as Cache Fabric
  participant M as Model Gateway

  U->>UI: Open PDF
  UI->>H: create reading session
  H->>C: check parse cache by PDF hash
  alt parse cache hit
    C-->>H: parsed structure
  else parse cache miss
    H->>P: parse PDF
    P-->>H: structure + chunks
    H->>C: write parse + embedding cache
  end
  H->>C: build paper context pack
  H->>M: optional cache warmup
  H-->>UI: paper ready
```

### 16.2 用户追问

```mermaid
sequenceDiagram
  participant U as User
  participant UI as Desktop UI
  participant H as Hermes Core
  participant R as Retriever
  participant C as Cache Fabric
  participant M as Model Gateway

  U->>UI: Ask question
  UI->>H: user turn
  H->>H: classify intent
  H->>C: check retrieval cache
  alt retrieval hit
    C-->>H: evidence pack
  else retrieval miss
    H->>R: hybrid search + rerank
    R-->>H: evidence pack
    H->>C: write retrieval cache
  end
  H->>C: assemble context pack
  H->>M: run with cache policy
  M-->>H: streamed answer + usage
  H->>C: record cache event
  H-->>UI: answer with evidence links
```

---

## 17. 开发路线

### Phase 0：架构骨架

目标：跑通桌面 app、本地库、模型调用。

交付：

1. Electron + React 桌面壳。
2. SQLite 数据库。
3. PDF 拖拽导入。
4. API key 设置。
5. Model Gateway 最小实现。
6. cache_events 表。

### Phase 1：Cache-Aware PDF Reader

目标：单篇论文问答具备高缓存命中基础。

交付：

1. PDF.js 阅读器。
2. PDF 文本抽取。
3. paper manifest。
4. context pack builder。
5. OpenAI / Claude 两个 provider adapter。
6. `cached_tokens` / cache read-write 统计。
7. 右侧 Hermes Reader。

### Phase 2：Paper Pipeline

目标：解析和索引稳定。

交付：

1. GROBID 接入。
2. section tree。
3. figure/table/citation extraction。
4. parse cache。
5. embedding cache。
6. SQLite FTS5 + LanceDB hybrid retrieval。
7. evidence pack。

### Phase 3：Hermes Agents

目标：多 agent 但不破坏缓存。

交付：

1. Reader agent。
2. Critic agent。
3. Reviewer agent。
4. Writer agent。
5. agent contract versioning。
6. artifact store。
7. artifact-to-context bridge。

### Phase 4：Deep Reading Mode

目标：达到高缓存命中体验。

交付：

1. session pinning。
2. cache warmup。
3. optional keepalive。
4. session summary compaction。
5. cache hit dashboard。
6. cache miss attribution。
7. cost estimate。

### Phase 5：Research Memory

目标：从单篇论文扩展到研究方向。

交付：

1. workspace manifest。
2. collection manifest。
3. concept cards。
4. claim maps。
5. related work matrix。
6. Zotero sync。
7. semantic response cache。

### Phase 6：Plugin / MCP Runtime

目标：接近 Codex Desktop / Claude Code Desktop 的扩展能力。

交付：

1. MCP client。
2. tool permission UI。
3. filesystem tools。
4. Zotero tools。
5. browser tools。
6. terminal tools。
7. custom agent/plugin manifest。

---

## 18. 实现优先级

### 必须先做

1. Context Pack。
2. Model Gateway。
3. Cache Usage Telemetry。
4. Paper Manifest。
5. Stable Prompt Compiler。
6. Parse Cache。
7. Embedding Cache。

### 可以后做

1. Semantic Response Cache。
2. Cache Keepalive。
3. 1 小时缓存策略 UI。
4. 多 provider 自动路由。
5. 插件市场。

### 不建议第一版做

1. 云端团队协作。
2. 复杂权限组织管理。
3. 自研 PDF 解析引擎。
4. 自研向量数据库。
5. 一开始就做 Tauri 重写。

---

## 19. MVP 推荐闭环

第一版只做一个非常锋利的闭环：

```text
拖入 PDF
  -> 解析并生成 paper manifest
  -> 建立本地索引
  -> 打开 Deep Reading session
  -> Hermes Reader 回答问题
  -> 回答带证据回链
  -> 连续追问高缓存命中
  -> 生成结构化阅读笔记
```

MVP 成功标准：

1. 用户能连续读一篇论文 30 分钟。
2. 第 3 轮之后缓存命中率稳定上升。
3. AI 回答都能跳回 PDF。
4. 重启应用后论文无需重新解析。
5. 同一论文再次打开时显著更快。

---

## 20. 风险与对策

| 风险 | 表现 | 对策 |
|---|---|---|
| Provider 缓存规则变化 | 命中率突然下降 | cache telemetry + adapter versioning |
| Prompt 前缀不稳定 | 每轮 cached tokens 很低 | canonical serializer + snapshot tests |
| Tool schema 过大 | 输入 token 膨胀 | agent-specific tool bundles |
| PDF 解析不稳定 | paper manifest 经常变 | parse version pinning |
| Evidence 排序变化 | prefix 后内容变化过多 | evidence pack cache + stable sort |
| 长任务 TTL 过期 | 5 分钟后成本升高 | optional keepalive + 1h policy |
| 多 agent 上下文污染 | token 越来越多 | artifact store，不传完整对话 |
| 隐私担忧 | 未发表论文上传云端 | local model mode + workspace policy |

---

## 21. 工程测试

### 21.1 Snapshot Tests

对 prompt compiler 做 snapshot：

```text
same input -> exact same compiled prompt
same paper manifest -> exact same canonical text
same tool bundle -> exact same schema order
same session summary -> exact same block hash
```

### 21.2 Cache Regression Tests

构造标准任务：

```text
open paper
ask summary
ask method
ask limitation
ask follow-up
ask figure question
```

每次版本变更后比较：

1. input tokens。
2. cached tokens。
3. stable prefix tokens。
4. prompt hash。
5. latency。
6. estimated cost。

### 21.3 Golden Papers

准备 20 篇测试论文：

1. 机器学习长论文。
2. 系统论文。
3. 数学公式多论文。
4. 扫描版论文。
5. 图表密集论文。
6. 引用密集综述。

---

## 22. 目录结构建议

```text
openbook/
  apps/
    desktop/
      src/
        main/
        renderer/
        preload/
  crates/
    openbook-core/
      src/
        cache/
        fs/
        tasks/
        security/
  packages/
    model-gateway/
      src/
        adapters/
        prompt/
        usage/
    hermes-agents/
      src/
        reader/
        critic/
        reviewer/
        writer/
    context-pack/
      src/
        canonicalize/
        compiler/
        schemas/
  workers/
    paper-worker/
      openbook_paper/
        grobid/
        ocr/
        embedding/
        figures/
  migrations/
  docs/
  fixtures/
    golden-papers/
```

---

## 23. 关键决策

1. OpenBook 应优先 Electron，而不是一开始 Tauri。
2. Hermes Core 必须有 Context Pack，而不是临时拼 prompt。
3. 缓存命中率必须进入 telemetry，而不是靠感觉。
4. Prompt 编译必须可 snapshot、可 hash、可重放。
5. Agent 之间用 artifact 交接，不共享完整聊天记录。
6. Paper Manifest 是论文阅读缓存命中的核心资产。
7. 动态 evidence 永远放在稳定前缀之后。
8. 高缓存命中是产品能力，也是成本护城河。

---

## 24. 参考资料

1. OpenAI Prompt Caching: https://platform.openai.com/docs/guides/prompt-caching/overview
2. Anthropic Prompt Caching: https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching
3. Electron: https://www.electronjs.org/
4. PDF.js: https://github.com/mozilla/pdf.js
5. SQLite FTS5: https://www.sqlite.org/fts5.html
6. LanceDB: https://docs.lancedb.com/
7. GROBID: https://grobid.readthedocs.io/

