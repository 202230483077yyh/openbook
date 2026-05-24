import Database from "better-sqlite3";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname_resolved =
  typeof __dirname !== "undefined"
    ? __dirname
    : dirname(fileURLToPath(import.meta.url));

/**
 * Initialize the SQLite database with schema.
 * Runs migrations in order.
 */
export function initDatabase(dbPath: string): Database.Database {
  const db = new Database(dbPath);

  // Enable WAL mode for better concurrent performance
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  db.pragma("busy_timeout = 5000");

  // Run migrations
  runMigrations(db);

  return db;
}

function runMigrations(db: Database.Database): void {
  // Create migrations tracking table
  db.exec(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      filename TEXT NOT NULL UNIQUE,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Find migration files — in production they're bundled alongside
  const migrationsDir = join(__dirname_resolved, "..", "..", "..", "..", "migrations");

  const appliedStmt = db.prepare("SELECT filename FROM _migrations");
  const applied = new Set(
    (appliedStmt.all() as Array<{ filename: string }>).map((r) => r.filename)
  );

  const migrationFiles = ["001_initial.sql"];

  for (const filename of migrationFiles) {
    if (applied.has(filename)) continue;

    let sql: string;
    try {
      sql = readFileSync(join(migrationsDir, filename), "utf-8");
    } catch {
      // In production, migrations may be embedded
      console.warn(`Migration file not found: ${filename}, skipping file-based migration`);
      continue;
    }

    const transaction = db.transaction(() => {
      db.exec(sql);
      db.prepare("INSERT INTO _migrations (filename) VALUES (?)").run(filename);
    });

    transaction();
    console.log(`Applied migration: ${filename}`);
  }
}

/**
 * Close database connection gracefully.
 */
export function closeDatabase(db: Database.Database): void {
  db.close();
}
