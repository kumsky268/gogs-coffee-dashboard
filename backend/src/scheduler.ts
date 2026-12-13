import fs from 'fs';
import path from 'path';
import { fetchReviewsViaApify } from './apify';
import { BACKEND_ROOT, config, getSettings } from './config';
import {
  addLog,
  attachQrOrigins,
  countReviews,
  deleteBySource,
  getLastScrapeLog,
  getProfile,
  insertReview,
  upsertProfile,
} from './db';
import { parseImportedReviews } from './importer';
import { scrapeGoogleMaps } from './scraper';
import { generateSimulatedReview, getSeedReviews } from './seed';
import { analyzeReview } from './sentiment';
import { broadcast } from './sse';
import type { RawReview, Review, ReviewSource, ScrapeLog } from './types';
import { relativeToDate, reviewHash } from './utils';

let timer: NodeJS.Timeout | null = null;
let isScraping = false;
let nextRunAt: string | null = null;
/**
 * Jadwal backoff cerdas untuk jeda propagasi indeks Google (listugcposts):
 * Google Maps Mobile langsung menampilkan review "[BARU]" & menaikkan total_reviews (mis. 155 -> 156),
 * namun feed web publik Google (listugcposts yang dibaca Apify) sering butuh jeda propagasi 30 menit - beberapa jam.
 * Jadwal retry hemat kredit: langsung (0m), +15m, +45m, +120m, lalu tiap 180m sampai review terindeks.
 */
let lastSeenProfileTotal = 0;
let apifyAttemptsForCurrentTotal = 0;
let nextApifyRetryAtMs = 0;
const APIFY_BACKOFF_MINUTES = [15, 30, 75, 180];

function buildReviewRecord(
  cid: string,
  raw: RawReview,
  source: ReviewSource,
  now: Date,
  explicitPublishedAt?: string
): Review {
  const analysis = analyzeReview(raw.review_text, raw.rating);
  const published = explicitPublishedAt ?? relativeToDate(raw.relative_time, now).toISOString();
  const id = raw.review_id || reviewHash(raw.author_name, raw.rating, raw.review_text);
  return {
    review_id: id,
    cid,
    author_name: raw.author_name || 'Pengguna Google',
    author_badge: raw.author_badge ?? null,
    author_photo: raw.author_photo ?? null,
    rating: Math.min(5, Math.max(1, Math.round(raw.rating || 5))),
    review_text: raw.review_text || '',
    relative_time: raw.relative_time || 'Baru saja',
    published_at: published,
    scraped_at: now.toISOString(),
    owner_reply: raw.owner_reply ?? null,
    source,
    sentiment: analysis.sentiment,
    sentiment_score: analysis.score,
    aspects: analysis.aspects,
    keywords: analysis.keywords,
  };
}

export function getSyncState() {
  const s = getSettings();
  return {
    isScraping,
    intervalMinutes: s.intervalMinutes,
    nextRunAt,
    cid: s.cid,
    lastLog: getLastScrapeLog(s.cid),
  };
}

export async function runSync(
  trigger: 'startup' | 'jadwal' | 'manual' = 'manual',
  forceFull = false
): Promise<{ log: ScrapeLog; newReviews: Review[]; seeded: boolean; alreadyRunning?: boolean }> {
  const { cid } = getSettings();
  if (isScraping) {
    const fallbackLog =
      getLastScrapeLog(cid) ??
      ({
        id: 0,
        cid,
        trigger,
        status: 'sukses',
        started_at: new Date().toISOString(),
        finished_at: new Date().toISOString(),
        duration_ms: 0,
        found: 0,
        inserted: 0,
        message: 'Sinkronisasi sedang berjalan, mohon tunggu...',
      } as ScrapeLog);
    return { log: fallbackLog, newReviews: [], seeded: false, alreadyRunning: true };
  }

  isScraping = true;
  const started = new Date();
  const liveExisting = countReviews(cid, 'live');
  const existingProfile = getProfile(cid);
  const expectedTotal = existingProfile?.total_reviews ?? config.initialLimit;
  const needsFullBackfill =
    forceFull ||
    trigger === 'manual' ||
    liveExisting === 0 ||
    liveExisting < Math.floor(expectedTotal * 0.8);
  const isInitial = liveExisting === 0;
  const limit = needsFullBackfill
    ? Math.max(config.initialLimit, expectedTotal + 30)
    : config.pollLimit;

  broadcast('sync-start', {
    cid,
    trigger,
    startedAt: started.toISOString(),
    limit,
  });

  try {
    const res = await scrapeGoogleMaps({
      cid,
      limit,
      log: (msg) => console.log(`[SCRAPER:${trigger}] ${msg}`),
    });

    const finished = new Date();
    const newReviews: Review[] = [];

    if (res.profile) {
      upsertProfile({
        cid,
        name: res.profile.name,
        address: res.profile.address,
        rating: res.profile.rating,
        total_reviews: res.profile.total_reviews,
        popular_times: res.profile.popular_times,
        star_distribution: res.profile.star_distribution,
        place_url: res.finalUrl?.includes('/maps/place/') ? res.finalUrl : undefined,
        updated_at: finished.toISOString(),
      });
    }

    if (res.ok && res.reviews.length > 0) {
      // Jika sebelumnya sempat terisi seed fallback karena gagal koneksi, bersihkan seed otomatis ketika live berhasil
      if (isInitial && countReviews(cid, 'seed') > 0) {
        deleteBySource(cid, 'seed');
      }

      for (const raw of res.reviews) {
        const record = buildReviewRecord(cid, raw, 'live', finished);
        if (insertReview(record)) {
          newReviews.push(record);
        }
      }
    }

    // ---- SMART HYBRID APIFY TRIGGER (DIKENDALIKAN TOMBOL ON/OFF APIFY_AUTO_SYNC) ----
    const { apifyToken, apifyAutoSync } = getSettings();
    const currentProfile = getProfile(cid);
    const currentLive = countReviews(cid, 'live');
    const targetProfileTotal = res.profile?.total_reviews ?? currentProfile?.total_reviews ?? 0;

    if (targetProfileTotal !== lastSeenProfileTotal) {
      lastSeenProfileTotal = targetProfileTotal;
      apifyAttemptsForCurrentTotal = 0;
      nextApifyRetryAtMs = 0;
    }

    let apifyNote = '';
    let apifyOk = false;
    const nowMs = Date.now();
    const shouldCallApify =
      Boolean(apifyToken) &&
      apifyAutoSync &&
      ((targetProfileTotal > currentLive && nowMs >= nextApifyRetryAtMs) ||
        (!res.ok && apifyAttemptsForCurrentTotal < 1));

    if (shouldCallApify) {
      const waitIdx = Math.min(apifyAttemptsForCurrentTotal, APIFY_BACKOFF_MINUTES.length - 1);
      nextApifyRetryAtMs = nowMs + APIFY_BACKOFF_MINUTES[waitIdx] * 60_000;
      apifyAttemptsForCurrentTotal++;
      const delta = Math.max(1, targetProfileTotal - currentLive);
      const maxApify =
        delta > 20 ? Math.min(350, targetProfileTotal + 15) : Math.max(10, delta + 5);
      console.log(
        `[SMART-HYBRID] Percobaan #${apifyAttemptsForCurrentTotal} untuk total=${targetProfileTotal} (SQLite=${currentLive}). Memanggil Apify newest (${maxApify})...`
      );
      const apifyRes = await fetchReviewsViaApify({
        cid,
        placeUrl: currentProfile?.place_url,
        maxReviews: maxApify,
        log: (m) => console.log(`[APIFY:${trigger}] ${m}`),
      });

      if (apifyRes.ok) {
        apifyOk = true;
        const apifyNow = new Date();
        if (apifyRes.totalReviews || apifyRes.overallRating) {
          upsertProfile({
            cid,
            name: currentProfile?.name ?? null,
            address: currentProfile?.address ?? null,
            rating: apifyRes.overallRating ?? currentProfile?.rating ?? null,
            total_reviews: apifyRes.totalReviews ?? currentProfile?.total_reviews ?? null,
            popular_times: currentProfile?.popular_times ?? null,
            star_distribution: currentProfile?.star_distribution ?? null,
            place_url: currentProfile?.place_url ?? null,
            updated_at: apifyNow.toISOString(),
          });
        }
        let apifyAdded = 0;
        for (const item of apifyRes.reviews) {
          const record = buildReviewRecord(cid, item, 'live', apifyNow, item.published_at);
          if (insertReview(record)) {
            newReviews.push(record);
            apifyAdded++;
          }
        }
        apifyNote = ` • Smart Hybrid Apify: +${apifyAdded} ulasan terbaru disimpan`;
      } else {
        apifyNote = ` • Catatan Apify: ${apifyRes.message}`;
      }
    }

    const overallOk = res.ok || apifyOk;
    const finalFinished = new Date();
    const status: ScrapeLog['status'] =
      overallOk ? 'sukses' : res.blocked ? 'captcha' : 'gagal';
    const baseMsg = res.ok ? res.message : apifyOk ? 'Sinkronisasi via Apify berhasil.' : res.message;
    const logEntry = addLog({
      cid,
      trigger: apifyOk ? `${trigger}+apify` : trigger,
      status,
      started_at: started.toISOString(),
      finished_at: finalFinished.toISOString(),
      duration_ms: finalFinished.getTime() - started.getTime(),
      found: res.reviews.length + (apifyOk ? newReviews.length : 0),
      inserted: newReviews.length,
      message:
        overallOk && newReviews.length > 0
          ? `${baseMsg} (+${newReviews.length} ulasan baru disimpan)${apifyNote}`
          : overallOk
            ? `${baseMsg} (tidak ada ulasan baru)${apifyNote}`
            : `${res.message}${apifyNote}`,
    });

    // Fallback seed data HANYA jika database masih kosong dan scraping pertama gagal
    let seeded = false;
    if (!overallOk && countReviews(cid) === 0 && config.autoSeed) {
      const seededCount = seedDemoReviews(cid, 'Fallback otomatis karena database kosong & scraping pertama gagal');
      seeded = seededCount > 0;
    }

    // Pancarkan event ulasan baru ke seluruh client SSE yang sedang terbuka
    const enrichedNew = newReviews.length > 0 ? attachQrOrigins(cid, newReviews) : [];
    if (enrichedNew.length > 0 && (!isInitial || enrichedNew.length <= 15)) {
      broadcast('new-reviews', {
        source: 'live',
        count: enrichedNew.length,
        reviews: enrichedNew.slice(0, 15),
      });
    }

    broadcast('sync-complete', {
      log: logEntry,
      newCount: newReviews.length,
      isInitial,
      seeded,
      syncState: getSyncState(),
    });

    return { log: logEntry, newReviews, seeded };
  } finally {
    isScraping = false;
    scheduleNextTick();
  }
}

/** Suntikkan data awal (seed) bila dibutuhkan. */
export function seedDemoReviews(cid: string, reason = 'Data demo dimuat manual'): number {
  const now = new Date();
  const seeds = getSeedReviews(now);
  let inserted = 0;
  for (const s of seeds) {
    const record = buildReviewRecord(cid, s, 'seed', now, s.published_at);
    if (insertReview(record)) inserted++;
  }
  const logEntry = addLog({
    cid,
    trigger: 'seed',
    status: 'seed',
    started_at: now.toISOString(),
    finished_at: now.toISOString(),
    duration_ms: 0,
    found: seeds.length,
    inserted,
    message: `${reason} (${inserted} ulasan demo ditambahkan).`,
  });
  broadcast('sync-complete', {
    log: logEntry,
    newCount: inserted,
    isInitial: true,
    seeded: true,
    syncState: getSyncState(),
  });
  return inserted;
}

/** Suntikkan 1 ulasan simulasi realistis & pancarkan seketika lewat SSE untuk demo presentasi. */
export function simulateNewReview(custom?: {
  author_name?: string;
  rating?: number;
  review_text?: string;
}): { review: Review; log: ScrapeLog } {
  const { cid } = getSettings();
  const now = new Date();
  const raw = generateSimulatedReview();
  if (custom?.author_name?.trim()) raw.author_name = custom.author_name.trim();
  if (custom?.rating && custom.rating >= 1 && custom.rating <= 5) raw.rating = Math.round(custom.rating);
  if (custom?.review_text !== undefined && custom.review_text.trim()) raw.review_text = custom.review_text.trim();

  const rawReview = buildReviewRecord(cid, raw, 'simulasi', now, now.toISOString());
  insertReview(rawReview);
  const review = attachQrOrigins(cid, [rawReview])[0];

  const logEntry = addLog({
    cid,
    trigger: 'simulasi',
    status: 'simulasi',
    started_at: now.toISOString(),
    finished_at: now.toISOString(),
    duration_ms: 5,
    found: 1,
    inserted: 1,
    message: `Simulasi ulasan baru: ${review.author_name} (${review.rating}★ • ${review.sentiment.toUpperCase()})`,
  });

  broadcast('new-reviews', {
    source: 'simulasi',
    count: 1,
    reviews: [review],
  });

  broadcast('sync-complete', {
    log: logEntry,
    newCount: 1,
    isInitial: false,
    seeded: false,
    syncState: getSyncState(),
  });

  return { review, log: logEntry };
}

/** Panggil Apify secara langsung (tanpa menunggu Playwright) untuk menarik N ulasan terbaru. */
export async function runDirectApifySync(maxReviews = 15): Promise<{
  ok: boolean;
  log: ScrapeLog;
  newReviews: Review[];
  alreadyRunning?: boolean;
}> {
  const { cid } = getSettings();
  if (isScraping) {
    const fallbackLog =
      getLastScrapeLog(cid) ??
      ({
        id: 0,
        cid,
        trigger: 'apify',
        status: 'sukses',
        started_at: new Date().toISOString(),
        finished_at: new Date().toISOString(),
        duration_ms: 0,
        found: 0,
        inserted: 0,
        message: 'Sinkronisasi sedang berjalan, mohon tunggu...',
      } as ScrapeLog);
    return { ok: false, log: fallbackLog, newReviews: [], alreadyRunning: true };
  }

  isScraping = true;
  const started = new Date();
  broadcast('sync-start', { cid, trigger: 'apify', startedAt: started.toISOString(), limit: maxReviews });

  try {
    const profile = getProfile(cid);
    const currentLive = countReviews(cid, 'live');
    const profileTotal = profile?.total_reviews ?? 0;
    const effectiveMax =
      profileTotal > currentLive + 20
        ? Math.min(350, profileTotal + 15)
        : Math.max(maxReviews, profileTotal - currentLive + 5);

    const apifyRes = await fetchReviewsViaApify({
      cid,
      placeUrl: profile?.place_url,
      maxReviews: effectiveMax,
      log: (m) => console.log(`[APIFY:direct] ${m}`),
    });

    const finished = new Date();
    const newReviews: Review[] = [];

    if (apifyRes.ok) {
      if (apifyRes.totalReviews || apifyRes.overallRating) {
        upsertProfile({
          cid,
          name: profile?.name ?? null,
          address: profile?.address ?? null,
          rating: apifyRes.overallRating ?? profile?.rating ?? null,
          total_reviews: apifyRes.totalReviews ?? profile?.total_reviews ?? null,
          popular_times: profile?.popular_times ?? null,
          star_distribution: profile?.star_distribution ?? null,
          place_url: profile?.place_url ?? null,
          updated_at: finished.toISOString(),
        });
      }
      for (const item of apifyRes.reviews) {
        const record = buildReviewRecord(cid, item, 'live', finished, item.published_at);
        if (insertReview(record)) {
          newReviews.push(record);
        }
      }
    }

    const logEntry = addLog({
      cid,
      trigger: 'apify',
      status: apifyRes.ok ? 'sukses' : 'gagal',
      started_at: started.toISOString(),
      finished_at: finished.toISOString(),
      duration_ms: apifyRes.durationMs,
      found: apifyRes.reviews.length,
      inserted: newReviews.length,
      message: apifyRes.ok
        ? `${apifyRes.message} (+${newReviews.length} ulasan baru disimpan ke SQLite)`
        : apifyRes.message,
    });

    if (newReviews.length > 0) {
      const enrichedNew = attachQrOrigins(cid, newReviews);
      broadcast('new-reviews', {
        source: 'live',
        count: enrichedNew.length,
        reviews: enrichedNew.slice(0, 15),
      });
    }

    broadcast('sync-complete', {
      log: logEntry,
      newCount: newReviews.length,
      isInitial: false,
      seeded: false,
      syncState: getSyncState(),
    });

    return { ok: apifyRes.ok, log: logEntry, newReviews };
  } finally {
    isScraping = false;
  }
}

/** Impor massal ulasan Google Maps (JSON / CSV / Teks Copy-Paste) + analisis NLP penuh ke SQLite. */
export function importBulkReviews(rawInput: string): {
  ok: boolean;
  format: 'json' | 'csv' | 'teks' | 'kosong';
  found: number;
  inserted: number;
  totalLive: number;
  message: string;
} {
  const { cid } = getSettings();
  const started = new Date();
  const { format, reviews } = parseImportedReviews(rawInput);

  if (!reviews.length) {
    return {
      ok: false,
      format,
      found: 0,
      inserted: 0,
      totalLive: countReviews(cid, 'live'),
      message:
        'Tidak ada ulasan yang terdeteksi dari teks/file. Pastikan menyalin dari tab Ulasan Google Maps, format JSON, atau CSV.',
    };
  }

  const newReviews: Review[] = [];
  for (const raw of reviews) {
    const record = buildReviewRecord(cid, raw, 'live', started);
    if (insertReview(record)) {
      newReviews.push(record);
    }
  }
  const inserted = newReviews.length;

  const finished = new Date();
  const totalLive = countReviews(cid, 'live');
  const message = `Import ${format.toUpperCase()}: ${reviews.length} ulasan terbaca, ${inserted} ulasan baru disimpan (total ${totalLive} ulasan di SQLite).`;

  const logEntry = addLog({
    cid,
    trigger: `import-${format}`,
    status: 'sukses',
    started_at: started.toISOString(),
    finished_at: finished.toISOString(),
    duration_ms: finished.getTime() - started.getTime(),
    found: reviews.length,
    inserted,
    message,
  });

  if (inserted > 0 && inserted <= 15) {
    const enrichedNew = attachQrOrigins(cid, newReviews);
    broadcast('new-reviews', {
      source: 'live',
      count: inserted,
      reviews: enrichedNew,
    });
  }

  broadcast('sync-complete', {
    log: logEntry,
    newCount: inserted,
    isInitial: false,
    seeded: false,
    syncState: getSyncState(),
  });

  return {
    ok: true,
    format,
    found: reviews.length,
    inserted,
    totalLive,
    message,
  };
}

function scheduleNextTick(): void {
  if (timer) clearTimeout(timer);
  const { intervalMinutes } = getSettings();
  const ms = Math.max(1, intervalMinutes) * 60_000;
  nextRunAt = new Date(Date.now() + ms).toISOString();
  timer = setTimeout(() => {
    runSync('jadwal').catch((err) => console.error('[SCHEDULER] Error:', err));
  }, ms);
  timer.unref?.();
}

/** Muat snapshot data awal (backend/data/initial-reviews.json) otomatis saat git clone baru memiliki SQLite kosong. */
function bootstrapInitialSnapshotIfEmpty(): void {
  const { cid } = getSettings();
  if (countReviews(cid) > 0) return;
  const snapshotPath = path.join(BACKEND_ROOT, 'data', 'initial-reviews.json');
  if (!fs.existsSync(snapshotPath)) return;
  try {
    const raw = JSON.parse(fs.readFileSync(snapshotPath, 'utf8')) as {
      cid?: string;
      profile?: {
        name: string | null;
        address: string | null;
        rating: number | null;
        total_reviews: number | null;
        star_distribution?: Record<'1' | '2' | '3' | '4' | '5', number> | null;
        place_url?: string | null;
      } | null;
      reviews?: Array<RawReview & { published_at?: string }>;
    };
    if (raw.cid && raw.cid !== cid) return;
    const now = new Date();
    if (raw.profile) {
      upsertProfile({
        cid,
        name: raw.profile.name,
        address: raw.profile.address,
        rating: raw.profile.rating,
        total_reviews: raw.profile.total_reviews,
        popular_times: null,
        star_distribution: raw.profile.star_distribution ?? null,
        place_url: raw.profile.place_url ?? null,
        updated_at: now.toISOString(),
      });
    }
    let added = 0;
    for (const r of raw.reviews ?? []) {
      const rec = buildReviewRecord(cid, r, 'live', now, r.published_at);
      if (insertReview(rec)) added++;
    }
    if (added > 0) {
      console.log(`[BOOTSTRAP] Memuat ${added} ulasan awal Gogs Coffee dari data/initial-reviews.json`);
    }
  } catch (err) {
    console.warn('[BOOTSTRAP] Gagal membaca initial-reviews.json:', (err as Error).message);
  }
}

export function startScheduler(runImmediate = true): void {
  bootstrapInitialSnapshotIfEmpty();
  scheduleNextTick();
  if (runImmediate) {
    setTimeout(() => {
      runSync('startup').catch((err) => console.error('[SCHEDULER:startup] Error:', err));
    }, 800);
  }
}

export function restartScheduler(): void {
  scheduleNextTick();
  broadcast('settings-updated', {
    syncState: getSyncState(),
  });
}
