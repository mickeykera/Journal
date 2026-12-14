import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.resolve(process.cwd(), process.env.JOURNAL_DATA_DIR || "data");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const DB_PATH = path.join(DATA_DIR, "journal.db");

fs.mkdirSync(UPLOADS_DIR, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    passcode_hash TEXT,
    auto_lock_minutes INTEGER NOT NULL DEFAULT 5,
    theme_preference TEXT NOT NULL DEFAULT 'system',
    bio TEXT,
    avatar_url TEXT,
    banner_url TEXT,
    profile_color TEXT,
    profile_song_url TEXT,
    top_connections_json TEXT DEFAULT '[]',
    is_pro INTEGER NOT NULL DEFAULT 0,
    plan_type TEXT DEFAULT 'free',
    subscription_status TEXT DEFAULT 'active',
    stripe_customer_id TEXT,
    subscription_current_period_end INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    device_name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_seen_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    entry_date INTEGER NOT NULL,
    mood_valence REAL,
    mood_kind TEXT,
    feelings_json TEXT NOT NULL DEFAULT '[]',
    contexts_json TEXT NOT NULL DEFAULT '[]',
    prompt_id TEXT,
    prompt_text TEXT,
    location_label TEXT NOT NULL DEFAULT '',
    is_bookmarked INTEGER NOT NULL DEFAULT 0,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    word_count INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_entries_user_updated ON entries(user_id, updated_at);
  CREATE INDEX IF NOT EXISTS idx_entries_user_date ON entries(user_id, entry_date DESC);

  CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    entry_id TEXT NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK(kind IN ('photo', 'audio')),
    mime_type TEXT NOT NULL,
    file_name TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    duration_sec REAL,
    caption TEXT NOT NULL DEFAULT '',
    waveform_json TEXT,
    storage_path TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_attachments_user_updated ON attachments(user_id, updated_at);
  CREATE INDEX IF NOT EXISTS idx_attachments_entry ON attachments(entry_id);

  CREATE TABLE IF NOT EXISTS saved_links (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    source_platform TEXT NOT NULL DEFAULT '',
    tags_json TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'want',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_saved_links_user ON saved_links(user_id);
  CREATE INDEX IF NOT EXISTS idx_saved_links_user_status ON saved_links(user_id, status);
`);

// Migration: add MySpace-style profile columns to existing databases
const userColumns = db.prepare(`PRAGMA table_info(users)`).all().map((r) => r.name);
if (!userColumns.includes('bio')) {
  db.exec(`ALTER TABLE users ADD COLUMN bio TEXT`);
}
if (!userColumns.includes('avatar_url')) {
  db.exec(`ALTER TABLE users ADD COLUMN avatar_url TEXT`);
}
if (!userColumns.includes('banner_url')) {
  db.exec(`ALTER TABLE users ADD COLUMN banner_url TEXT`);
}
if (!userColumns.includes('profile_color')) {
  db.exec(`ALTER TABLE users ADD COLUMN profile_color TEXT`);
}
if (!userColumns.includes('profile_song_url')) {
  db.exec(`ALTER TABLE users ADD COLUMN profile_song_url TEXT`);
}
if (!userColumns.includes('top_connections_json')) {
  db.exec(`ALTER TABLE users ADD COLUMN top_connections_json TEXT DEFAULT '[]'`);
}
if (!userColumns.includes('is_pro')) {
  db.exec(`ALTER TABLE users ADD COLUMN is_pro INTEGER NOT NULL DEFAULT 0`);
}
if (!userColumns.includes('plan_type')) {
  db.exec(`ALTER TABLE users ADD COLUMN plan_type TEXT DEFAULT 'free'`);
}
if (!userColumns.includes('subscription_status')) {
  db.exec(`ALTER TABLE users ADD COLUMN subscription_status TEXT DEFAULT 'active'`);
}
if (!userColumns.includes('stripe_customer_id')) {
  db.exec(`ALTER TABLE users ADD COLUMN stripe_customer_id TEXT`);
}
if (!userColumns.includes('subscription_current_period_end')) {
  db.exec(`ALTER TABLE users ADD COLUMN subscription_current_period_end INTEGER`);
}

export { DATA_DIR, UPLOADS_DIR, DB_PATH };
