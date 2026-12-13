import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { config } from './config';
import type { PlaceProfile, PopularHour, QrScan, Review, ReviewSource, ScrapeLog, Sentiment, StarDistribution } from './types';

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

CREATE TABLE IF NOT EXISTS qr_scans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  cid TEXT NOT NULL,
  visitor_name TEXT,
  device_type TEXT NOT NULL DEFAULT 'Desktop/Lainnya',
  user_agent TEXT NOT NULL DEFAULT '',
  scanned_at TEXT NOT NULL,
  continued_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_qr_scans_cid_time ON qr_scans(cid, scanned_at DESC);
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

// ---------- Pelacak Scan QR & Pencocokan Pengunjung ----------
export function detectDeviceType(ua: string): QrScan['device_type'] {
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod|ios/i.test(ua)) return 'iPhone/iOS';
  return 'Desktop/Lainnya';
}

export function recordQrScan(cid: string, userAgent: string, visitorName?: string | null): QrScan {
  const now = new Date().toISOString();
  const device_type = detectDeviceType(userAgent);
  const cleanName = visitorName?.trim() ? visitorName.trim().slice(0, 100) : null;
  const info = db
    .prepare(
      `INSERT INTO qr_scans (cid, visitor_name, device_type, user_agent, scanned_at, continued_at)
       VALUES (@cid, @visitor_name, @device_type, @user_agent, @scanned_at, @continued_at)`
    )
    .run({
      cid,
      visitor_name: cleanName,
      device_type,
      user_agent: (userAgent || '').slice(0, 300),
      scanned_at: now,
      continued_at: cleanName ? now : null,
    });
  return {
    id: Number(info.lastInsertRowid),
    cid,
    visitor_name: cleanName,
    device_type,
    user_agent: (userAgent || '').slice(0, 300),
    scanned_at: now,
    continued_at: cleanName ? now : null,
  };
}

export function updateQrCheckin(
  cid: string,
  scanId: number | null | undefined,
  visitorName: string | null | undefined,
  userAgent = ''
): QrScan {
  const now = new Date().toISOString();
  const cleanName = visitorName?.trim() ? visitorName.trim().slice(0, 100) : null;
  if (scanId && Number.isFinite(scanId)) {
    const existing = db.prepare('SELECT * FROM qr_scans WHERE id = ? AND cid = ?').get(scanId, cid) as QrScan | undefined;
    if (existing) {
      const nextName = cleanName ?? existing.visitor_name;
      db.prepare('UPDATE qr_scans SET visitor_name = ?, continued_at = ? WHERE id = ?').run(nextName, now, existing.id);
      return {
        ...existing,
        visitor_name: nextName,
        continued_at: now,
      };
    }
  }
  const created = recordQrScan(cid, userAgent, cleanName);
  db.prepare('UPDATE qr_scans SET continued_at = ? WHERE id = ?').run(now, created.id);
  return { ...created, continued_at: now };
}

export function getQrScans(cid: string, limit = 500): QrScan[] {
  return db
    .prepare('SELECT * FROM qr_scans WHERE cid = ? ORDER BY id DESC LIMIT ?')
    .all(cid, limit) as QrScan[];
}

export function countQrScans(cid: string, sinceIso?: string): number {
  if (sinceIso) {
    const row = db
      .prepare('SELECT COUNT(*) c FROM qr_scans WHERE cid = ? AND scanned_at >= ?')
      .get(cid, sinceIso) as { c: number };
    return row.c;
  }
  const row = db.prepare('SELECT COUNT(*) c FROM qr_scans WHERE cid = ?').get(cid) as { c: number };
  return row.c;
}

export function clearQrScans(cid: string): number {
  return db.prepare('DELETE FROM qr_scans WHERE cid = ?').run(cid).changes;
}

function normPersonName(s: string | null | undefined): string {
  return (s || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isNameMatch(authorNorm: string, visitorNorm: string): boolean {
  if (!authorNorm || !visitorNorm || visitorNorm.length < 2) return false;
  if (authorNorm === visitorNorm) return true;
  if (visitorNorm.length >= 3) {
    const aTokens = authorNorm.split(' ');
    const vTokens = visitorNorm.split(' ');
    // Cocok jika semua kata pada nama check-in muncul sebagai kata/awalan kata pada nama akun Google
    const allVisitorInAuthor = vTokens.every((vt) =>
      vt.length >= 3 ? aTokens.some((at) => at === vt || at.startsWith(vt)) : aTokens.includes(vt)
    );
    if (allVisitorInAuthor) return true;
    // Atau nama akun Google pendek cocok penuh dengan kata pertama check-in
    if (authorNorm.length >= 3 && vTokens.some((vt) => vt === authorNorm)) return true;
  }
  return false;
}

/**
 * Pasangkan daftar ulasan dengan riwayat scan QR:
 * 1) qr_verified : Nama pengulas cocok dengan nama check-in halaman sapaan QR.
 * 2) qr_time     : Pengunjung tidak isi nama, tetapi ulasan masuk/terbit dalam 0–60 menit setelah scan QR.
 * 3) direct_gmaps: Tanpa kecocokan nama maupun aktivitas scan QR berdekatan.
 */
export function attachQrOrigins(cid: string, reviews: Review[]): Review[] {
  if (!reviews.length) return [];
  const scans = getQrScans(cid, 1000);
  if (!scans.length) {
    return reviews.map((r) => ({
      ...r,
      qr_origin: 'direct_gmaps',
      qr_matched_name: null,
      qr_scanned_at: null,
    }));
  }

  // Gunakan seluruh ulasan terbaru di DB agar klaim 1-scan-untuk-1-ulasan konsisten baik saat SSE maupun GET /api/dashboard
  const allDbReviews = reviews.length < 5 ? queryReviews({ cid }) : reviews;
  const targetIds = new Set(reviews.map((r) => r.review_id));
  const pool = [
    ...allDbReviews,
    ...reviews.filter((r) => !allDbReviews.some((d) => d.review_id === r.review_id)),
  ].map((r) => ({ ...r }));
  // Urutkan pool dari yang paling awal terbit ke terbaru di sekitar waktu scan agar scan pertama diklaim oleh ulasan pertama setelah scan
  pool.sort((a, b) => a.scraped_at.localeCompare(b.scraped_at) || a.published_at.localeCompare(b.published_at));

  const scansAsc = [...scans].reverse(); // urut kronologis dari scan paling awal ke terbaru
  const namedScans = scansAsc.filter((s) => Boolean(s.visitor_name?.trim()));
  const anonScans = scansAsc.filter((s) => !s.visitor_name?.trim());
  const usedScanIds = new Set<number>();

  // Pass 1: Pencocokan Nama Check-in (Terverifikasi)
  for (const rev of pool) {
    const authorNorm = normPersonName(rev.author_name);
    const pubMs = new Date(rev.published_at).getTime();
    const scrapedMs = new Date(rev.scraped_at).getTime();
    const matched = namedScans.find((s) => {
      if (usedScanIds.has(s.id)) return false;
      const vNorm = normPersonName(s.visitor_name);
      if (!isNameMatch(authorNorm, vNorm)) return false;
      const scanMs = new Date(s.scanned_at).getTime();
      return Math.max(pubMs, scrapedMs) >= scanMs - 24 * 3_600_000;
    });

    if (matched) {
      usedScanIds.add(matched.id);
      rev.qr_origin = 'qr_verified';
      rev.qr_matched_name = matched.visitor_name;
      rev.qr_scanned_at = matched.scanned_at;
    }
  }

  // Pass 2: Pencocokan Jendela Waktu (0 s.d. 60 menit setelah scan QR TANPA nama)
  const WINDOW_AFTER_MS = 60 * 60_000;
  const TOLERANCE_BEFORE_MS = 5 * 60_000;

  for (const rev of pool) {
    if (rev.qr_origin === 'qr_verified') continue;
    const pubMs = new Date(rev.published_at).getTime();
    const scrapedMs = new Date(rev.scraped_at).getTime();
    if (Math.abs(scrapedMs - pubMs) > 48 * 3_600_000) {
      rev.qr_origin = 'direct_gmaps';
      rev.qr_matched_name = null;
      rev.qr_scanned_at = null;
      continue;
    }

    const timeScan = anonScans.find((s) => {
      if (usedScanIds.has(s.id)) return false;
      const refIso = s.continued_at || s.scanned_at;
      const scanMs = new Date(refIso).getTime();
      const diffPub = pubMs - scanMs;
      const diffScraped = scrapedMs - scanMs;
      const okPub = diffPub >= -TOLERANCE_BEFORE_MS && diffPub <= WINDOW_AFTER_MS;
      const okScraped = diffScraped >= -TOLERANCE_BEFORE_MS && diffScraped <= WINDOW_AFTER_MS;
      return okPub || okScraped;
    });

    if (timeScan) {
      usedScanIds.add(timeScan.id);
      rev.qr_origin = 'qr_time';
      rev.qr_matched_name = null;
      rev.qr_scanned_at = timeScan.scanned_at;
    } else {
      rev.qr_origin = 'direct_gmaps';
      rev.qr_matched_name = null;
      rev.qr_scanned_at = null;
    }
  }

  const byId = new Map(pool.filter((r) => targetIds.has(r.review_id)).map((r) => [r.review_id, r]));
  return reviews.map((r) => byId.get(r.review_id) ?? { ...r, qr_origin: 'direct_gmaps' });
}
