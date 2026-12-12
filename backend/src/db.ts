import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { config } from './config';
import type { PlaceProfile, PopularHour, Review, ReviewSource, ScrapeLog, Sentiment, StarDistribution } from './types';

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

export const db = new Database(config.dbPath);
// Mode DELETE (bukan WAL) agar lebih ramah terhadap sinkronisasi OneDrive (tanpa file -wal/-shm permanen).
db.pragma('journal_mode = DELETE');
db.pragma('busy_timeout = 5000');

db.exec(`
CREATE TABLE IF NOT EXISTS reviews (
  review_id TEXT PRIMARY KEY,
  cid TEXT NOT NULL,
  author_name TEXT NOT NULL,
  author_badge TEXT,
  author_photo TEXT,
  rating INTEGER NOT NULL,
  review_text TEXT NOT NULL DEFAULT '',
  relative_time TEXT,
  published_at TEXT NOT NULL,
  scraped_at TEXT NOT NULL,
  owner_reply TEXT,
  source TEXT NOT NULL DEFAULT 'live',
  sentiment TEXT NOT NULL,
  sentiment_score REAL NOT NULL,
  aspects TEXT NOT NULL DEFAULT '{}',
  keywords TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_reviews_cid_pub ON reviews(cid, published_at DESC);

CREATE TABLE IF NOT EXISTS place_profile (
  cid TEXT PRIMARY KEY,
  name TEXT,
  address TEXT,
  rating REAL,
  total_reviews INTEGER,
  popular_times TEXT,
  star_distribution TEXT,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS scrape_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid TEXT NOT NULL,
  trigger TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL,
  duration_ms INTEGER NOT NULL DEFAULT 0,
  found INTEGER NOT NULL DEFAULT 0,
  inserted INTEGER NOT NULL DEFAULT 0,
  message TEXT NOT NULL DEFAULT ''
);
`);

// Migrasi ringan kolom tambahan bila DB sudah terlanjur dibuat sebelumnya
try {
  db.exec('ALTER TABLE place_profile ADD COLUMN star_distribution TEXT');
} catch {
  /* kolom sudah ada */
}
try {
  db.exec('ALTER TABLE place_profile ADD COLUMN place_url TEXT');
} catch {
  /* kolom sudah ada */
}

interface ReviewRow extends Omit<Review, 'aspects' | 'keywords'> {
  aspects: string;
  keywords: string;
}

function safeJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function rowToReview(row: ReviewRow): Review {
  return { ...row, aspects: safeJson(row.aspects, {}), keywords: safeJson(row.keywords, []) };
}

const insertStmt = db.prepare(`
INSERT OR IGNORE INTO reviews
  (review_id, cid, author_name, author_badge, author_photo, rating, review_text, relative_time,
   published_at, scraped_at, owner_reply, source, sentiment, sentiment_score, aspects, keywords)
VALUES
  (@review_id, @cid, @author_name, @author_badge, @author_photo, @rating, @review_text, @relative_time,
   @published_at, @scraped_at, @owner_reply, @source, @sentiment, @sentiment_score, @aspects, @keywords)
`);

/** Simpan ulasan; return true jika benar-benar baru (bukan duplikat). */
export function insertReview(r: Review): boolean {
  const info = insertStmt.run({
    ...r,
    aspects: JSON.stringify(r.aspects),
    keywords: JSON.stringify(r.keywords),
  });
  return info.changes > 0;
}

const existsStmt = db.prepare('SELECT 1 FROM reviews WHERE review_id = ?');
export function reviewExists(id: string): boolean {
  return !!existsStmt.get(id);
}

export function updateOwnerReply(id: string, reply: string | null): void {
  db.prepare('UPDATE reviews SET owner_reply = ? WHERE review_id = ?').run(reply, id);
}

export interface ReviewQuery {
  cid: string;
  since?: string | null;
  until?: string | null;
  sentiment?: Sentiment | null;
}

export function queryReviews(q: ReviewQuery): Review[] {
  const where: string[] = ['cid = @cid'];
  if (q.since) where.push('published_at >= @since');
  if (q.until) where.push('published_at < @until');
  if (q.sentiment) where.push('sentiment = @sentiment');
  const rows = db
    .prepare(`SELECT * FROM reviews WHERE ${where.join(' AND ')} ORDER BY published_at DESC, scraped_at DESC`)
    .all({ cid: q.cid, since: q.since ?? null, until: q.until ?? null, sentiment: q.sentiment ?? null }) as ReviewRow[];
  return rows.map(rowToReview);
}

export function getReview(id: string): Review | null {
  const row = db.prepare('SELECT * FROM reviews WHERE review_id = ?').get(id) as ReviewRow | undefined;
  return row ? rowToReview(row) : null;
}

export function countReviews(cid: string, source?: ReviewSource): number {
  const row = source
    ? (db.prepare('SELECT COUNT(*) c FROM reviews WHERE cid = ? AND source = ?').get(cid, source) as { c: number })
    : (db.prepare('SELECT COUNT(*) c FROM reviews WHERE cid = ?').get(cid) as { c: number });
  return row.c;
}

export function deleteBySource(cid: string, source: ReviewSource): number {
  return db.prepare('DELETE FROM reviews WHERE cid = ? AND source = ?').run(cid, source).changes;
}

export function oldestPublished(cid: string): string | null {
  const row = db.prepare('SELECT MIN(published_at) m FROM reviews WHERE cid = ?').get(cid) as { m: string | null };
  return row.m;
}

// ---------- Profil tempat ----------
export function upsertProfile(p: PlaceProfile): void {
  const existing = getProfile(p.cid);
  db.prepare(
    `INSERT INTO place_profile (cid, name, address, rating, total_reviews, popular_times, star_distribution, place_url, updated_at)
     VALUES (@cid, @name, @address, @rating, @total_reviews, @popular_times, @star_distribution, @place_url, @updated_at)
     ON CONFLICT(cid) DO UPDATE SET name=@name, address=@address, rating=@rating,
       total_reviews=@total_reviews, popular_times=@popular_times, star_distribution=@star_distribution,
       place_url=@place_url, updated_at=@updated_at`
  ).run({
    cid: p.cid,
    name: p.name ?? existing?.name ?? null,
    address: p.address ?? existing?.address ?? null,
    rating: p.rating ?? existing?.rating ?? null,
    total_reviews: p.total_reviews ?? existing?.total_reviews ?? null,
    popular_times: JSON.stringify(p.popular_times ?? existing?.popular_times ?? null),
    star_distribution: JSON.stringify(p.star_distribution ?? existing?.star_distribution ?? null),
    place_url: p.place_url ?? existing?.place_url ?? null,
    updated_at: p.updated_at,
  });
}

export function getProfile(cid: string): PlaceProfile | null {
  const row = db.prepare('SELECT * FROM place_profile WHERE cid = ?').get(cid) as
    | (Omit<PlaceProfile, 'popular_times' | 'star_distribution'> & {
        popular_times: string | null;
        star_distribution?: string | null;
      })
    | undefined;
  if (!row) return null;
  return {
    ...row,
    popular_times: safeJson<PopularHour[] | null>(row.popular_times, null),
    star_distribution: safeJson<StarDistribution | null>(row.star_distribution, null),
  };
}

// ---------- Log scraping ----------
export function addLog(log: Omit<ScrapeLog, 'id'>): ScrapeLog {
  const info = db
    .prepare(
      `INSERT INTO scrape_logs (cid, trigger, status, started_at, finished_at, duration_ms, found, inserted, message)
       VALUES (@cid, @trigger, @status, @started_at, @finished_at, @duration_ms, @found, @inserted, @message)`
    )
    .run(log);
  return { ...log, id: Number(info.lastInsertRowid) };
}

export function getLogs(limit = 5): ScrapeLog[] {
  return db.prepare('SELECT * FROM scrape_logs ORDER BY id DESC LIMIT ?').all(limit) as ScrapeLog[];
}

export function getLastScrapeLog(cid: string): ScrapeLog | null {
  const row = db
    .prepare(
      `SELECT * FROM scrape_logs WHERE cid = ? AND status IN ('sukses','gagal','captcha') ORDER BY id DESC LIMIT 1`
    )
    .get(cid) as ScrapeLog | undefined;
  return row ?? null;
}

export function getLastSuccessLog(cid: string): ScrapeLog | null {
  const row = db
    .prepare(`SELECT * FROM scrape_logs WHERE cid = ? AND status = 'sukses' ORDER BY id DESC LIMIT 1`)
    .get(cid) as ScrapeLog | undefined;
  return row ?? null;
}
