import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { DATA_DIR, sha1, toIsoNow } from './util.mjs';

export function openDb() {
  const file = path.join(DATA_DIR, 'radar.sqlite3');
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS listings (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      source_id TEXT NOT NULL,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      fingerprint TEXT NOT NULL,
      content_hash TEXT NOT NULL,
      payload TEXT NOT NULL,
      first_seen TEXT NOT NULL,
      last_seen TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      UNIQUE(source, source_id)
    );
    CREATE INDEX IF NOT EXISTS idx_listings_active ON listings(is_active, kind);
    CREATE INDEX IF NOT EXISTS idx_listings_fingerprint ON listings(fingerprint);
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT NOT NULL,
      finished_at TEXT,
      status TEXT NOT NULL,
      stats TEXT NOT NULL DEFAULT '{}',
      errors TEXT NOT NULL DEFAULT '[]'
    );
    CREATE TABLE IF NOT EXISTS enrichments (
      id TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      payload TEXT NOT NULL,
      fetched_at TEXT NOT NULL
    );
  `);
  return db;
}

export function startRun(db) {
  const started = toIsoNow();
  const result = db.prepare('INSERT INTO runs (started_at, status) VALUES (?, ?)').run(started, 'running');
  return { id: result.lastInsertRowid, started };
}

export function finishRun(db, runId, status, stats, errors) {
  db.prepare('UPDATE runs SET finished_at = ?, status = ?, stats = ?, errors = ? WHERE id = ?')
    .run(toIsoNow(), status, JSON.stringify(stats), JSON.stringify(errors), runId);
}

export function upsertListings(db, listings) {
  const now = toIsoNow();
  const upsert = db.prepare(`
    INSERT INTO listings (id, source, source_id, kind, title, fingerprint, content_hash, payload, first_seen, last_seen, is_active)
    VALUES (@id, @source, @sourceId, @kind, @title, @fingerprint, @contentHash, @payload, @now, @now, 1)
    ON CONFLICT(source, source_id) DO UPDATE SET
      kind = excluded.kind,
      title = excluded.title,
      fingerprint = excluded.fingerprint,
      content_hash = excluded.content_hash,
      payload = excluded.payload,
      last_seen = excluded.last_seen,
      is_active = 1
  `);
  const markInactive = db.prepare('UPDATE listings SET is_active = 0 WHERE source = ? AND source_id NOT IN (SELECT value FROM json_each(?))');
  const bySource = new Map();
  for (const item of listings) {
    if (!bySource.has(item.source)) bySource.set(item.source, []);
    bySource.get(item.source).push(item.sourceId);
    upsert.run({
      id: item.id,
      source: item.source,
      sourceId: item.sourceId,
      kind: item.kind,
      title: item.title,
      fingerprint: item.fingerprint,
      contentHash: item.contentHash,
      payload: JSON.stringify(item),
      now,
    });
  }
  for (const [source, ids] of bySource.entries()) {
    markInactive.run(source, JSON.stringify(ids));
  }
  return { count: listings.length, at: now };
}

export function readActiveListings(db) {
  return db.prepare('SELECT payload FROM listings WHERE is_active = 1').all()
    .map((row) => JSON.parse(row.payload));
}

export function getEnrichment(db, id) {
  const row = db.prepare('SELECT payload, fetched_at FROM enrichments WHERE id = ?').get(id);
  return row ? { payload: JSON.parse(row.payload), fetchedAt: row.fetched_at } : null;
}

export function setEnrichment(db, id, url, payload) {
  db.prepare(`
    INSERT INTO enrichments (id, url, payload, fetched_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET url = excluded.url, payload = excluded.payload, fetched_at = excluded.fetched_at
  `).run(id, url, JSON.stringify(payload), toIsoNow());
}

export function contentHash(payload) {
  return sha1(JSON.stringify(payload));
}
