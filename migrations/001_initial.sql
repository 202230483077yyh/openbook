-- OpenBook Database Schema v0.1.0
-- @see Design Doc §11

-- Core paper table
CREATE TABLE IF NOT EXISTS papers (
  id TEXT PRIMARY KEY,
  sha256 TEXT NOT NULL,
  title TEXT,
  authors_json TEXT,
  year INTEGER,
  venue TEXT,
  abstract TEXT,
  imported_at TEXT NOT NULL DEFAULT (datetime('now')),
  parser_version TEXT,
  manifest_hash TEXT,
  pdf_path TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_papers_sha256 ON papers(sha256);

-- Paper sections (section tree)
CREATE TABLE IF NOT EXISTS paper_sections (
  id TEXT PRIMARY KEY,
  paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  parent_id TEXT,
  title TEXT,
  level INTEGER,
  order_index INTEGER,
  page_start INTEGER,
  page_end INTEGER,
  text_hash TEXT
);

CREATE INDEX IF NOT EXISTS idx_paper_sections_paper ON paper_sections(paper_id);

-- Paper chunks (paragraphs, blocks)
CREATE TABLE IF NOT EXISTS paper_chunks (
  id TEXT PRIMARY KEY,
  paper_id TEXT NOT NULL REFERENCES papers(id) ON DELETE CASCADE,
  section_id TEXT REFERENCES paper_sections(id),
  kind TEXT,
  page INTEGER,
  bbox_json TEXT,
  text TEXT,
  text_hash TEXT,
  token_count INTEGER,
  embedding_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_paper_chunks_paper ON paper_chunks(paper_id);
CREATE INDEX IF NOT EXISTS idx_paper_chunks_section ON paper_chunks(section_id);

-- Sessions
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  paper_id TEXT REFERENCES papers(id),
  workspace_id TEXT,
  provider TEXT,
  model TEXT,
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  summary_hash TEXT,
  cache_mode TEXT NOT NULL DEFAULT 'quick_ask'
);

CREATE INDEX IF NOT EXISTS idx_sessions_paper ON sessions(paper_id);

-- Messages
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system', 'tool')),
  content TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  context_pack_id TEXT,
  usage_json TEXT
);

CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id);

-- Context packs (for replay and debugging)
CREATE TABLE IF NOT EXISTS context_packs (
  id TEXT PRIMARY KEY,
  scope TEXT,
  hash TEXT,
  version INTEGER,
  blocks_json TEXT,
  token_estimate INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Cache events (telemetry)
-- @see Design Doc §14
CREATE TABLE IF NOT EXISTS cache_events (
  id TEXT PRIMARY KEY,
  session_id TEXT REFERENCES sessions(id),
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  request_hash TEXT,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  cached_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  cache_write_tokens INTEGER NOT NULL DEFAULT 0,
  cache_hit_rate REAL NOT NULL DEFAULT 0.0,
  cache_policy_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cache_events_session ON cache_events(session_id);
CREATE INDEX IF NOT EXISTS idx_cache_events_created ON cache_events(created_at);

-- Cache entries metadata
-- @see Design Doc §11.2
CREATE TABLE IF NOT EXISTS cache_entries (
  key TEXT PRIMARY KEY,
  cache_type TEXT NOT NULL,
  scope TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  value_ref TEXT,
  token_count INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  last_hit_at TEXT,
  hit_count INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  version TEXT
);

CREATE INDEX IF NOT EXISTS idx_cache_entries_type ON cache_entries(cache_type);

-- Settings (key-value store)
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
