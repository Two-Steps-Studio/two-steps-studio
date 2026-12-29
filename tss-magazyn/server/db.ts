// The library's own database: one SQLite file next to the assets. It is kept
// apart from the studio's Supabase on purpose, so a problem in one never
// stops the other, and it needs no extra container or memory.
import { DatabaseSync, type SQLInputValue } from "node:sqlite";

// Append only: a released step never changes, a new one goes at the end.
const MIGRATIONS = [`
  CREATE TABLE users (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, avatar TEXT, staff INTEGER NOT NULL DEFAULT 0,
    checked_at INTEGER NOT NULL, created_at TEXT NOT NULL
  );
  CREATE TABLE sessions (
    token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL
  );
  CREATE TABLE assets (
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
    author TEXT NOT NULL DEFAULT '', source_url TEXT NOT NULL DEFAULT '', license TEXT NOT NULL,
    license_note TEXT NOT NULL DEFAULT '', ai INTEGER NOT NULL DEFAULT 0, team TEXT,
    version_id TEXT NOT NULL, created_by TEXT NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT
  );
  CREATE INDEX assets_created ON assets (created_at);
  CREATE TABLE versions (
    id TEXT PRIMARY KEY, asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE, n INTEGER NOT NULL,
    sha256 TEXT NOT NULL, crc32 INTEGER NOT NULL, name TEXT NOT NULL, ext TEXT NOT NULL, size INTEGER NOT NULL,
    info TEXT NOT NULL DEFAULT '{}', thumb INTEGER NOT NULL DEFAULT 0, note TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, UNIQUE (asset_id, n)
  );
  CREATE INDEX versions_sha ON versions (sha256);
  CREATE TABLE asset_tags (
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE, tag TEXT NOT NULL, PRIMARY KEY (asset_id, tag)
  ) WITHOUT ROWID;
  CREATE INDEX asset_tags_tag ON asset_tags (tag);
  CREATE TABLE collections (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL
  );
  CREATE TABLE collection_items (
    collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    added_at TEXT NOT NULL, PRIMARY KEY (collection_id, asset_id)
  ) WITHOUT ROWID;
  CREATE INDEX collection_items_asset ON collection_items (asset_id);
  CREATE TABLE favorites (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE, PRIMARY KEY (user_id, asset_id)
  ) WITHOUT ROWID;
  CREATE TABLE history (
    id INTEGER PRIMARY KEY, asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id), action TEXT NOT NULL, at TEXT NOT NULL
  );
  CREATE INDEX history_asset ON history (asset_id, id);
  CREATE TABLE uploads (
    id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL,
    size INTEGER NOT NULL, sha256 TEXT, crc32 INTEGER, created_at INTEGER NOT NULL
  );
  CREATE VIRTUAL TABLE search USING fts5(asset_id UNINDEXED, body, tokenize = 'unicode61');
`];

export type Row = Record<string, any>;

export class Db {
  readonly raw: DatabaseSync;

  constructor(file: string) {
    this.raw = new DatabaseSync(file);
    // temp_store: the container has no writable /tmp for large sorts.
    this.raw.exec("PRAGMA temp_store = MEMORY; PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
    const { user_version: at } = this.raw.prepare("PRAGMA user_version").get() as { user_version: number };
    for (let i = at; i < MIGRATIONS.length; i++) {
      this.tx(() => this.raw.exec(`${MIGRATIONS[i]}; PRAGMA user_version = ${i + 1};`));
    }
  }

  all(sql: string, ...args: SQLInputValue[]): Row[] { return this.raw.prepare(sql).all(...args); }
  get(sql: string, ...args: SQLInputValue[]): Row | undefined { return this.raw.prepare(sql).get(...args); }
  run(sql: string, ...args: SQLInputValue[]): number { return Number(this.raw.prepare(sql).run(...args).changes); }

  /** Everything inside happens or nothing does. `work` must not await. */
  tx<T>(work: () => T): T {
    this.raw.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.raw.exec("COMMIT");
      return result;
    } catch (error) {
      this.raw.exec("ROLLBACK");
      throw error;
    }
  }
}
