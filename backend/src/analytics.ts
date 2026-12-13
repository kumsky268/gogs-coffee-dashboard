import { BUSINESS, buildMapsUrl, getSettings } from './config';
import { attachQrOrigins, countQrScans, countReviews, getLastScrapeLog, getProfile, getQrScans, queryReviews } from './db';
import { ASPECTS, ASPECT_KEYS } from './sentiment';
import type { AspectKey, QrStats, RangeKey, Review, Sentiment } from './types';
import { RANGE_DAYS, rangeSince } from './utils';

export interface ReviewFilter {
  range: RangeKey;
  search?: string;
  keyword?: string;
  sentiment?: Sentiment | null;
  aspect?: AspectKey | null;
  rating?: number | null;
  origin?: 'qr' | 'direct' | null;
  sort?: 'terbaru' | 'terlama' | 'rating_tinggi' | 'rating_rendah';
}

export function filterReviews(cid: string, f: ReviewFilter): Review[] {
  const since = rangeSince(f.range);
  let list = attachQrOrigins(
    cid,
    queryReviews({ cid, since: since?.toISOString() ?? null, sentiment: f.sentiment ?? null })
  );
  if (f.origin === 'qr') {
    list = list.filter((r) => r.qr_origin === 'qr_verified' || r.qr_origin === 'qr_time');
  } else if (f.origin === 'direct') {
    list = list.filter((r) => r.qr_origin === 'direct_gmaps');
  }
  const q = (f.search ?? '').trim().toLowerCase();
  if (q) {
    list = list.filter(
      (r) =>
        r.review_text.toLowerCase().includes(q) ||
        r.author_name.toLowerCase().includes(q) ||
        r.keywords.some((k) => k.term.includes(q))
    );
  }
  const kw = (f.keyword ?? '').trim().toLowerCase();
  if (kw) list = list.filter((r) => r.keywords.some((k) => k.term === kw));
  if (f.aspect) list = list.filter((r) => !!r.aspects[f.aspect as AspectKey]);
  if (f.rating) list = list.filter((r) => r.rating === f.rating);
  switch (f.sort) {
    case 'terlama':
      list.sort((a, b) => a.published_at.localeCompare(b.published_at));
      break;
    case 'rating_tinggi':
      list.sort((a, b) => b.rating - a.rating || b.published_at.localeCompare(a.published_at));
      break;
    case 'rating_rendah':
      list.sort((a, b) => a.rating - b.rating || b.published_at.localeCompare(a.published_at));
      break;
    default:
      break; // sudah terbaru dari query
  }
  return list;
}

// ---------------------------------------------------------------------------
type Granularity = 'day' | 'week' | 'month' | 'quarter';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function startOf(d: Date, g: Granularity): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  if (g === 'week') {
    const day = (x.getDay() + 6) % 7; // Senin = 0
    x.setDate(x.getDate() - day);
  } else if (g === 'month') {
    x.setDate(1);
  } else if (g === 'quarter') {
    x.setDate(1);
    x.setMonth(Math.floor(x.getMonth() / 3) * 3);
  }
  return x;
}

function nextBucket(d: Date, g: Granularity): Date {
  const x = new Date(d);
  if (g === 'day') x.setDate(x.getDate() + 1);
  else if (g === 'week') x.setDate(x.getDate() + 7);
  else if (g === 'month') x.setMonth(x.getMonth() + 1);
  else x.setMonth(x.getMonth() + 3);
  return x;
}

function bucketLabel(d: Date, g: Granularity): string {
  if (g === 'day') return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (g === 'week') return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  if (g === 'month') return `${MONTHS[d.getMonth()]} '${String(d.getFullYear()).slice(2)}`;
  return `Q${Math.floor(d.getMonth() / 3) + 1} '${String(d.getFullYear()).slice(2)}`;
}

export interface TrendPoint {
  label: string;
  start: string;
  count: number;
  avgRating: number | null;
  positif: number;
  netral: number;
  negatif: number;
}

function buildTrend(reviews: Review[], range: RangeKey): { granularity: Granularity; points: TrendPoint[] } {
  const now = new Date();
  let start: Date;
  let g: Granularity;
  const days = RANGE_DAYS[range];
  if (days) {
    start = new Date(now.getTime() - days * 86_400_000);
    g = days <= 31 ? 'day' : days <= 90 ? 'week' : 'month';
  } else {
    const oldest = reviews.length ? new Date(reviews[reviews.length - 1].published_at) : new Date(now.getTime() - 180 * 86_400_000);
    start = oldest;
    const spanMonths = (now.getTime() - oldest.getTime()) / (30 * 86_400_000);
    g = spanMonths > 24 ? 'quarter' : spanMonths > 3 ? 'month' : 'week';
    if (spanMonths < 6 && g === 'month') start = new Date(now.getTime() - 180 * 86_400_000);
  }
  const buckets: TrendPoint[] = [];
  const keyIndex = new Map<number, number>();
  for (let b = startOf(start, g); b <= now; b = nextBucket(b, g)) {
    keyIndex.set(b.getTime(), buckets.length);
    buckets.push({ label: bucketLabel(b, g), start: b.toISOString(), count: 0, avgRating: null, positif: 0, netral: 0, negatif: 0 });
  }
  const sums = new Array(buckets.length).fill(0);
  for (const r of reviews) {
    const k = startOf(new Date(r.published_at), g).getTime();
    const idx = keyIndex.get(k);
    if (idx === undefined) continue;
    buckets[idx].count++;
    buckets[idx][r.sentiment]++;
    sums[idx] += r.rating;
  }
  buckets.forEach((b, i) => {
    b.avgRating = b.count ? Math.round((sums[i] / b.count) * 100) / 100 : null;
  });
  return { granularity: g, points: buckets };
}

/** Pola jam ramai default (estimasi) untuk jam operasional 17.00–02.00 WIB. */
const ESTIMATED_PEAK: Record<number, number> = { 17: 25, 18: 40, 19: 62, 20: 85, 21: 100, 22: 92, 23: 74, 0: 52, 1: 33, 2: 12 };
const OPEN_HOURS = [17, 18, 19, 20, 21, 22, 23, 0, 1, 2];

function buildPeakHours(popular: Array<{ hour: number; value: number }> | null | undefined) {
  const map = new Map((popular ?? []).map((p) => [p.hour, p.value]));
  const hasGoogle = OPEN_HOURS.some((h) => (map.get(h) ?? 0) > 0);
  return {
    source: hasGoogle ? ('google' as const) : ('estimasi' as const),
    data: OPEN_HOURS.map((h) => ({
      hour: h,
      label: `${String(h).padStart(2, '0')}.00`,
      value: hasGoogle ? map.get(h) ?? 0 : ESTIMATED_PEAK[h],
    })),
  };
}

const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0);

function buildQrStats(cid: string, allReviewsWithOrigin: Review[]): QrStats {
  const scans = getQrScans(cid, 500);
  // Awal hari ini dalam WIB (UTC+7)
  const now = new Date();
  const wibOffsetMs = 7 * 3_600_000;
  const wibNow = new Date(now.getTime() + wibOffsetMs);
  wibNow.setUTCHours(0, 0, 0, 0);
  const startOfTodayIso = new Date(wibNow.getTime() - wibOffsetMs).toISOString();

  let matchedReviewsVerified = 0;
  let matchedReviewsTime = 0;
  let directReviews = 0;
  for (const r of allReviewsWithOrigin) {
    if (r.qr_origin === 'qr_verified') matchedReviewsVerified++;
    else if (r.qr_origin === 'qr_time') matchedReviewsTime++;
    else directReviews++;
  }

  return {
    totalScans: countQrScans(cid),
    todayScans: countQrScans(cid, startOfTodayIso),
    namedCheckins: scans.filter((s) => Boolean(s.visitor_name?.trim())).length,
    continuedToMaps: scans.filter((s) => Boolean(s.continued_at)).length,
    matchedReviewsVerified,
    matchedReviewsTime,
    directReviews,
    recentScans: scans.slice(0, 8),
  };
}

export function buildAnalytics(f: ReviewFilter) {
  const { cid } = getSettings();
  const reviews = filterReviews(cid, { ...f, sentiment: null, aspect: null, rating: null, origin: null, sort: 'terbaru' });
  const profile = getProfile(cid);
  const total = reviews.length;

  // Sentimen
  const counts = { positif: 0, netral: 0, negatif: 0 } as Record<Sentiment, number>;
  let ratingSum = 0;
  let scoreSum = 0;
  const ratingDist = [5, 4, 3, 2, 1].map((star) => ({ star, count: 0, pct: 0 }));
  const byRating: Record<number, Record<Sentiment, number>> = {};
  for (const r of reviews) {
    counts[r.sentiment]++;
    ratingSum += r.rating;
    scoreSum += r.sentiment_score;
    ratingDist[5 - r.rating].count++;
    (byRating[r.rating] ??= { positif: 0, netral: 0, negatif: 0 })[r.sentiment]++;
  }
  ratingDist.forEach((d) => (d.pct = pct(d.count, total)));

  // Pertumbuhan (periode sebelumnya dengan panjang sama)
  const days = RANGE_DAYS[f.range] ?? 30;
  const now = Date.now();
  const allTracked = filterReviews(cid, { range: 'all', search: f.search, keyword: f.keyword });
  const inWindow = (r: Review, fromDays: number, toDays: number) => {
    const t = new Date(r.published_at).getTime();
    return t >= now - fromDays * 86_400_000 && t < now - toDays * 86_400_000;
  };
  const current = allTracked.filter((r) => inWindow(r, days, 0)).length;
  const previous = allTracked.filter((r) => inWindow(r, days * 2, days)).length;
  const growthPct = previous ? Math.round(((current - previous) / previous) * 1000) / 10 : current ? 100 : 0;

  // Aspek
  const aspects = ASPECT_KEYS.map((key) => {
    let mentions = 0;
    let sum = 0;
    const s = { positif: 0, netral: 0, negatif: 0 } as Record<Sentiment, number>;
    const termCount = new Map<string, number>();
    for (const r of reviews) {
      const a = r.aspects[key];
      if (!a) continue;
      mentions++;
      sum += a.score;
      s[a.sentiment]++;
      a.terms.forEach((t) => termCount.set(t, (termCount.get(t) ?? 0) + 1));
    }
    const positivePct = pct(s.positif, mentions);
    const negativePct = pct(s.negatif, mentions);
    return {
      key,
      name: ASPECTS[key].name,
      mentions,
      score: mentions ? Math.round((sum / mentions) * 10) / 10 : null,
      positif: s.positif,
      netral: s.netral,
      negatif: s.negatif,
      positivePct,
      neutralPct: pct(s.netral, mentions),
      negativePct,
      dominant: (negativePct >= 35 ? 'negatif' : positivePct >= 50 ? 'positif' : 'netral') as Sentiment,
      topTerms: Array.from(termCount.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([term, count]) => ({ term, count })),
    };
  });

  // Kata kunci
  const kwMap = new Map<string, { term: string; sentiment: Sentiment; count: number }>();
  for (const r of reviews) {
    for (const k of r.keywords) {
      const id = `${k.term}|${k.sentiment}`;
      const e = kwMap.get(id) ?? { term: k.term, sentiment: k.sentiment, count: 0 };
      e.count++;
      kwMap.set(id, e);
    }
  }
  const kwSorted = Array.from(kwMap.values()).sort((a, b) => b.count - a.count || a.term.localeCompare(b.term));
  const keywords = {
    positif: kwSorted.filter((k) => k.sentiment === 'positif').slice(0, 20),
    netral: kwSorted.filter((k) => k.sentiment === 'netral').slice(0, 20),
    negatif: kwSorted.filter((k) => k.sentiment === 'negatif').slice(0, 20),
  };

  const trend = buildTrend(reviews, f.range);
  const lastLog = getLastScrapeLog(cid);
  const liveCount = countReviews(cid, 'live');
  const seedCount = countReviews(cid, 'seed');
  const simCount = countReviews(cid, 'simulasi');

  const avgRating = total ? Math.round((ratingSum / total) * 100) / 100 : null;

  // Distribusi bintang resmi dari profil Google Maps (seluruh ulasan di Maps, mis. 155 ulasan)
  const officialDistRaw = profile?.star_distribution ?? null;
  const officialTotal = officialDistRaw
    ? ([5, 4, 3, 2, 1] as const).reduce((acc, s) => acc + (officialDistRaw[String(s) as '1' | '2' | '3' | '4' | '5'] ?? 0), 0)
    : 0;
  const officialRatingDistribution = officialDistRaw && officialTotal > 0
    ? ([5, 4, 3, 2, 1] as const).map((star) => {
        const count = officialDistRaw[String(star) as '1' | '2' | '3' | '4' | '5'] ?? 0;
        return { star, count, pct: pct(count, officialTotal) };
      })
    : null;

  return {
    generatedAt: new Date().toISOString(),
    range: f.range,
    business: { ...BUSINESS, mapsUrl: buildMapsUrl(cid), cid },
    profile: {
      name: profile?.name ?? BUSINESS.name,
      address: profile?.address ?? BUSINESS.address,
      rating: profile?.rating ?? avgRating,
      totalReviews: profile?.total_reviews ?? (officialTotal > 0 ? officialTotal : null),
      updatedAt: profile?.updated_at ?? null,
    },
    dataSource: liveCount > 0 ? 'live' : seedCount > 0 ? 'seed' : simCount > 0 ? 'simulasi' : 'kosong',
    sourceCounts: { live: liveCount, seed: seedCount, simulasi: simCount },
    kpi: {
      overallRating: profile?.rating ?? avgRating,
      totalReviewsProfile: profile?.total_reviews ?? (officialTotal > 0 ? officialTotal : null),
      trackedInRange: total,
      trackedAll: countReviews(cid),
      avgRatingInRange: avgRating,
      newInPeriod: current,
      previousPeriod: previous,
      growthPct,
      positivePct: pct(counts.positif, total),
      neutralPct: pct(counts.netral, total),
      negativePct: pct(counts.negatif, total),
      avgSentimentScore: total ? Math.round((scoreSum / total) * 1000) / 1000 : 0,
    },
    sentimentCounts: counts,
    sentimentByRating: [5, 4, 3, 2, 1].map((star) => ({ star: `${star}★`, ...(byRating[star] ?? { positif: 0, netral: 0, negatif: 0 }) })),
    ratingDistribution: ratingDist,
    officialRatingDistribution,
    trend,
    aspects,
    keywords,
    peakHours: buildPeakHours(profile?.popular_times),
    qrStats: buildQrStats(cid, allTracked),
    lastSync: lastLog,
  };
}

export type Analytics = ReturnType<typeof buildAnalytics>;

/** Ekspor CSV (UTF-8 + BOM agar terbaca rapi di Excel). */
export function reviewsToCsv(list: Review[]): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const originLabel = (r: Review) =>
    r.qr_origin === 'qr_verified'
      ? 'Scan QR (Terverifikasi)'
      : r.qr_origin === 'qr_time'
        ? 'Scan QR (Waktu Cocok)'
        : 'Langsung Google Maps';
  const header = [
    'review_id', 'nama_pengulas', 'asal_pengunjung', 'badge', 'rating', 'ulasan', 'waktu_relatif', 'estimasi_tanggal', 'sentimen',
    'skor_sentimen', 'kopi_menu', 'suasana_tempat', 'pelayanan', 'fasilitas', 'parkir_akses', 'kata_kunci', 'sumber', 'diambil_pada',
  ];
  const rows = list.map((r) => [
    r.review_id, r.author_name, originLabel(r), r.author_badge, r.rating, r.review_text, r.relative_time, r.published_at.slice(0, 10),
    r.sentiment, r.sentiment_score,
    ...ASPECT_KEYS.map((k) => (r.aspects[k] ? `${r.aspects[k]!.sentiment} (${r.aspects[k]!.score})` : '')),
    r.keywords.map((k) => k.term).join(' | '), r.source, r.scraped_at,
  ]);
  return '\uFEFF' + [header, ...rows].map((row) => row.map(esc).join(',')).join('\r\n');
}
