import type Database from "better-sqlite3";
import { v4 as uuid } from "uuid";
import type { Paper, Session, Message } from "@openbook/shared";

/**
 * Paper repository — CRUD operations for papers table.
 */
export class PaperRepository {
  constructor(private db: Database.Database) {}

  insert(paper: {
    sha256: string;
    title: string | null;
    authorsJson: string | null;
    year: number | null;
    venue: string | null;
    abstract: string | null;
    pdfPath: string;
    parserVersion: string | null;
  }): Paper {
    const id = uuid();
    this.db
      .prepare(
        `INSERT INTO papers (id, sha256, title, authors_json, year, venue, abstract, pdf_path, parser_version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        paper.sha256,
        paper.title,
        paper.authorsJson,
        paper.year,
        paper.venue,
        paper.abstract,
        paper.pdfPath,
        paper.parserVersion
      );

    return this.getById(id)!;
  }

  getById(id: string): Paper | undefined {
    const row = this.db
      .prepare("SELECT * FROM papers WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;

    return row ? this.mapRow(row) : undefined;
  }

  getBySha256(sha256: string): Paper | undefined {
    const row = this.db
      .prepare("SELECT * FROM papers WHERE sha256 = ?")
      .get(sha256) as Record<string, unknown> | undefined;

    return row ? this.mapRow(row) : undefined;
  }

  listAll(): Paper[] {
    const rows = this.db
      .prepare("SELECT * FROM papers ORDER BY imported_at DESC")
      .all() as Record<string, unknown>[];

    return rows.map((r) => this.mapRow(r));
  }

  delete(id: string): void {
    this.db.prepare("DELETE FROM papers WHERE id = ?").run(id);
  }

  getPdfPath(id: string): string | undefined {
    const row = this.db
      .prepare("SELECT pdf_path FROM papers WHERE id = ?")
      .get(id) as { pdf_path: string } | undefined;

    return row?.pdf_path;
  }

  private mapRow(row: Record<string, unknown>): Paper {
    return {
      id: row.id as string,
      sha256: row.sha256 as string,
      title: row.title as string | null,
      authorsJson: row.authors_json as string | null,
      year: row.year as number | null,
      venue: row.venue as string | null,
      abstract: row.abstract as string | null,
      importedAt: row.imported_at as string,
      parserVersion: row.parser_version as string | null,
      manifestHash: row.manifest_hash as string | null,
    };
  }
}

/**
 * Session repository.
 */
export class SessionRepository {
  constructor(private db: Database.Database) {}

  create(params: {
    paperId: string | null;
    provider: string | null;
    model: string | null;
    cacheMode: string;
  }): Session {
    const id = uuid();
    this.db
      .prepare(
        `INSERT INTO sessions (id, paper_id, provider, model, cache_mode)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(id, params.paperId, params.provider, params.model, params.cacheMode);

    return this.getById(id)!;
  }

  getById(id: string): Session | undefined {
    const row = this.db
      .prepare("SELECT * FROM sessions WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;

    return row ? this.mapRow(row) : undefined;
  }

  listByPaper(paperId: string): Session[] {
    const rows = this.db
      .prepare("SELECT * FROM sessions WHERE paper_id = ? ORDER BY started_at DESC")
      .all(paperId) as Record<string, unknown>[];

    return rows.map((r) => this.mapRow(r));
  }

  listAll(): Session[] {
    const rows = this.db
      .prepare("SELECT * FROM sessions ORDER BY updated_at DESC")
      .all() as Record<string, unknown>[];

    return rows.map((r) => this.mapRow(r));
  }

  private mapRow(row: Record<string, unknown>): Session {
    return {
      id: row.id as string,
      paperId: row.paper_id as string | null,
      workspaceId: row.workspace_id as string | null,
      provider: row.provider as string | null,
      model: row.model as string | null,
      startedAt: row.started_at as string,
      updatedAt: row.updated_at as string,
      summaryHash: row.summary_hash as string | null,
      cacheMode: row.cache_mode as Session["cacheMode"],
    };
  }
}

/**
 * Message repository.
 */
export class MessageRepository {
  constructor(private db: Database.Database) {}

  insert(params: {
    sessionId: string;
    role: Message["role"];
    content: string;
    contextPackId?: string;
    usageJson?: string;
  }): Message {
    const id = uuid();
    this.db
      .prepare(
        `INSERT INTO messages (id, session_id, role, content, context_pack_id, usage_json)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        params.sessionId,
        params.role,
        params.content,
        params.contextPackId ?? null,
        params.usageJson ?? null
      );

    return this.getById(id)!;
  }

  getById(id: string): Message | undefined {
    const row = this.db
      .prepare("SELECT * FROM messages WHERE id = ?")
      .get(id) as Record<string, unknown> | undefined;

    return row ? this.mapRow(row) : undefined;
  }

  listBySession(sessionId: string): Message[] {
    const rows = this.db
      .prepare("SELECT * FROM messages WHERE session_id = ? ORDER BY created_at ASC")
      .all(sessionId) as Record<string, unknown>[];

    return rows.map((r) => this.mapRow(r));
  }

  private mapRow(row: Record<string, unknown>): Message {
    return {
      id: row.id as string,
      sessionId: row.session_id as string,
      role: row.role as Message["role"],
      content: row.content as string,
      createdAt: row.created_at as string,
      contextPackId: row.context_pack_id as string | null,
      usageJson: row.usage_json as string | null,
    };
  }
}

/**
 * Cache events repository — for telemetry.
 */
export class CacheEventRepository {
  constructor(private db: Database.Database) {}

  record(params: {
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
  }): void {
    const id = uuid();
    this.db
      .prepare(
        `INSERT INTO cache_events
         (id, session_id, provider, model, request_hash, input_tokens, cached_tokens,
          cache_read_tokens, cache_write_tokens, cache_hit_rate, cache_policy_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        params.sessionId,
        params.provider,
        params.model,
        params.requestHash,
        params.inputTokens,
        params.cachedTokens,
        params.cacheReadTokens,
        params.cacheWriteTokens,
        params.cacheHitRate,
        params.cachePolicyJson
      );
  }

  getStats(sessionId?: string): {
    totalRequests: number;
    avgHitRate: number;
    totalInputTokens: number;
    totalCachedTokens: number;
  } {
    const where = sessionId ? "WHERE session_id = ?" : "";
    const args = sessionId ? [sessionId] : [];

    const row = this.db
      .prepare(
        `SELECT
           COUNT(*) as total_requests,
           AVG(cache_hit_rate) as avg_hit_rate,
           SUM(input_tokens) as total_input_tokens,
           SUM(cached_tokens) as total_cached_tokens
         FROM cache_events ${where}`
      )
      .get(...args) as Record<string, unknown>;

    return {
      totalRequests: (row.total_requests as number) ?? 0,
      avgHitRate: (row.avg_hit_rate as number) ?? 0,
      totalInputTokens: (row.total_input_tokens as number) ?? 0,
      totalCachedTokens: (row.total_cached_tokens as number) ?? 0,
    };
  }
}

/**
 * Settings repository — simple key-value store.
 */
export class SettingsRepository {
  constructor(private db: Database.Database) {}

  get(key: string): string | undefined {
    const row = this.db
      .prepare("SELECT value FROM settings WHERE key = ?")
      .get(key) as { value: string } | undefined;

    return row?.value;
  }

  set(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO settings (key, value, updated_at)
         VALUES (?, ?, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
      )
      .run(key, value);
  }

  delete(key: string): void {
    this.db.prepare("DELETE FROM settings WHERE key = ?").run(key);
  }

  getAll(): Record<string, string> {
    const rows = this.db
      .prepare("SELECT key, value FROM settings")
      .all() as Array<{ key: string; value: string }>;

    const result: Record<string, string> = {};
    for (const row of rows) {
      result[row.key] = row.value;
    }
    return result;
  }
}
