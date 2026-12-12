/**
 * Integrasi Smart Hybrid Apify (Actor: compass~google-maps-reviews-scraper)
 * Menggunakan fetch() bawaan Node.js tanpa dependency tambahan.
 * Dipanggil secara hemat HANYA saat terdeteksi penambahan ulasan baru (atau dipicu manual),
 * menarik ulasan dengan urutan "newest" sehingga bebas dari Tampilan Terbatas Google Maps.
 */
import { buildMapsUrl, getSettings } from './config';
import type { RawReview } from './types';
import { dateToRelative, reviewHash, sleep } from './utils';

const GOGS_CANONICAL_PLACE_URL =
  'https://www.google.com/maps/place/Gogs+Coffee/@-6.1980553,106.7227666,17z/data=!3m1!4b1!4m6!3m5!1s0x2e69f9b6bdea7bad:0xcd4554f08d24a846!8m2!3d-6.1980553!4d106.7227666!16s%2Fg%2F11fjzkh3jm?hl=id';

export interface ApifyVerifyResult {
  ok: boolean;
  username?: string;
  email?: string;
  planName?: string;
  message: string;
}

export async function verifyApifyToken(rawToken?: string): Promise<ApifyVerifyResult> {
  const token = (rawToken ?? getSettings().apifyToken).trim();
  if (!token) {
    return { ok: false, message: 'Token API Apify belum diisi.' };
  }

  try {
    const res = await fetch('https://api.apify.com/v2/users/me', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      return {
        ok: false,
        message:
          res.status === 401
            ? 'Token Apify tidak valid (401 Unauthorized). Pastikan menyalin Personal API Token dari Apify Console.'
            : `Gagal menghubungi Apify (HTTP ${res.status}).`,
      };
    }

    const body = (await res.json()) as {
      data?: {
        username?: string;
        email?: string;
        plan?: { id?: string; description?: string };
      };
    };
    const username = body.data?.username ?? 'apify-user';
    const planName = body.data?.plan?.id ?? 'FREE';
    return {
      ok: true,
      username,
      email: body.data?.email,
      planName,
      message: `Terhubung ke akun Apify @${username} (Paket: ${planName}).`,
    };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal memverifikasi token Apify: ${(err as Error).message}`,
    };
  }
}

export function resolveApifyTargetUrl(cid: string, storedPlaceUrl?: string | null): string {
  if (storedPlaceUrl && storedPlaceUrl.includes('/maps/place/')) {
    return storedPlaceUrl;
  }
  if (cid === '14791321943305136198') {
    return GOGS_CANONICAL_PLACE_URL;
  }
  return buildMapsUrl(cid);
}

export interface ApifyReviewItem extends RawReview {
  published_at?: string;
}

export interface ApifyFetchResult {
  ok: boolean;
  reviews: ApifyReviewItem[];
  totalReviews?: number | null;
  overallRating?: number | null;
  runId?: string;
  durationMs: number;
  message: string;
}

export async function fetchReviewsViaApify(opts: {
  cid: string;
  placeUrl?: string | null;
  maxReviews: number;
  token?: string;
  actorId?: string;
  log?: (msg: string) => void;
}): Promise<ApifyFetchResult> {
  const started = Date.now();
  const s = getSettings();
  const token = (opts.token ?? s.apifyToken).trim();
  const actorId = (opts.actorId ?? s.apifyActorId) || 'compass~google-maps-reviews-scraper';

  if (!token) {
    return {
      ok: false,
      reviews: [],
      durationMs: 0,
      message: 'Token Apify belum dikonfigurasi.',
    };
  }

  const targetUrl = resolveApifyTargetUrl(opts.cid, opts.placeUrl);
  const maxReviews = Math.min(500, Math.max(1, opts.maxReviews));

  try {
    opts.log?.(`Memulai Actor Apify (${actorId}) — maxReviews=${maxReviews}, sort=newest`);
    const startRes = await fetch(
      `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/runs?timeout=330`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          startUrls: [{ url: targetUrl }],
          maxReviews,
          reviewsSort: 'newest',
          language: 'id',
        }),
        signal: AbortSignal.timeout(25_000),
      }
    );

    if (!startRes.ok) {
      const errBody = await startRes.text().catch(() => '');
      return {
        ok: false,
        reviews: [],
        durationMs: Date.now() - started,
        message: `Apify menolak permintaan (HTTP ${startRes.status}): ${errBody.slice(0, 180)}`,
      };
    }

    const runPayload = (await startRes.json()) as {
      data?: { id?: string; status?: string; defaultDatasetId?: string };
    };
    const runId = runPayload.data?.id;
    let datasetId = runPayload.data?.defaultDatasetId;
    let status = runPayload.data?.status ?? 'RUNNING';

    if (!runId) {
      return {
        ok: false,
        reviews: [],
        durationMs: Date.now() - started,
        message: 'Apify tidak mengembalikan ID proses (runId).',
      };
    }

    // Polling status Actor Run setiap 3 detik (maksimal 360 detik agar cukup bila proxy internal Apify melakukan 2x retry 120 dtk)
    const deadline = Date.now() + 360_000;
    while (status === 'READY' || status === 'RUNNING') {
      if (Date.now() > deadline) {
        // Batalkan run di sisi Apify agar tidak terus memakai kredit jika sudah melewati batas tunggu
        await fetch(`https://api.apify.com/v2/actor-runs/${runId}/abort`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => undefined);
        return {
          ok: false,
          reviews: [],
          runId,
          durationMs: Date.now() - started,
          message: `Proses Apify (${runId}) melebihi batas tunggu 360 detik dan dibatalkan.`,
        };
      }
      await sleep(3000);
      const pollRes = await fetch(`https://api.apify.com/v2/actor-runs/${runId}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      });
      if (pollRes.ok) {
        const pollJson = (await pollRes.json()) as {
          data?: { status?: string; defaultDatasetId?: string; statusMessage?: string };
        };
        status = pollJson.data?.status ?? status;
        datasetId = pollJson.data?.defaultDatasetId ?? datasetId;
      }
    }

    if (status !== 'SUCCEEDED' || !datasetId) {
      return {
        ok: false,
        reviews: [],
        runId,
        durationMs: Date.now() - started,
        message: `Actor Apify berakhir dengan status ${status} (runId: ${runId}). Periksa kuota akun Apify Anda.`,
      };
    }

    // Ambil hasil dataset
    const itemsRes = await fetch(
      `https://api.apify.com/v2/datasets/${encodeURIComponent(datasetId)}/items?format=json&clean=true`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(25_000),
      }
    );

    if (!itemsRes.ok) {
      return {
        ok: false,
        reviews: [],
        runId,
        durationMs: Date.now() - started,
        message: `Gagal mengunduh dataset Apify (HTTP ${itemsRes.status}).`,
      };
    }

    const rawItems = (await itemsRes.json()) as Array<Record<string, unknown>>;
    const reviews: ApifyReviewItem[] = [];
    let totalReviews: number | null = null;
    let overallRating: number | null = null;
    const now = new Date();

    for (const it of rawItems) {
      if (!it || typeof it !== 'object') continue;
      if (typeof it.reviewsCount === 'number') totalReviews = it.reviewsCount;
      if (typeof it.totalScore === 'number') overallRating = it.totalScore;

      const rawStars = Number(it.stars ?? it.rating ?? 0);
      const rawId = typeof it.reviewId === 'string' ? it.reviewId.trim() : '';
      if (!rawId && !(rawStars >= 1 && rawStars <= 5)) continue;

      const author = String(it.name ?? it.reviewerName ?? 'Pengguna Google').trim();
      const rating = Math.min(5, Math.max(1, Math.round(rawStars || 5)));
      const text = String(it.text ?? it.textTranslated ?? '')
        .replace(/<br\s*\/?>/gi, '\n')
        .trim();

      const badgeParts: string[] = [];
      if (it.isLocalGuide) badgeParts.push('Local Guide');
      if (typeof it.reviewerNumberOfReviews === 'number' && it.reviewerNumberOfReviews > 0) {
        badgeParts.push(`${it.reviewerNumberOfReviews} ulasan`);
      }

      let publishedIso: string | undefined;
      if (typeof it.publishedAtDate === 'string' && it.publishedAtDate) {
        const parsed = new Date(it.publishedAtDate);
        if (!Number.isNaN(parsed.getTime())) {
          publishedIso = parsed.toISOString();
        }
      }

      const relativeTime = publishedIso
        ? dateToRelative(new Date(publishedIso), now)
        : String(it.publishAt ?? 'Baru saja').trim();

      const reviewId = rawId
        ? rawId.startsWith('gm_')
          ? rawId
          : `gm_${rawId}`
        : reviewHash(author, rating, text);

      reviews.push({
        review_id: reviewId,
        author_name: author,
        author_badge: badgeParts.length ? badgeParts.join(' · ') : null,
        author_photo: typeof it.reviewerPhotoUrl === 'string' ? it.reviewerPhotoUrl : null,
        rating,
        review_text: text,
        relative_time: relativeTime,
        owner_reply:
          typeof it.responseFromOwnerText === 'string' && it.responseFromOwnerText.trim()
            ? it.responseFromOwnerText.trim()
            : null,
        published_at: publishedIso,
      });
    }

    return {
      ok: true,
      reviews,
      totalReviews,
      overallRating,
      runId,
      durationMs: Date.now() - started,
      message: `Apify berhasil menarik ${reviews.length} ulasan terbaru (newest).`,
    };
  } catch (err) {
    return {
      ok: false,
      reviews: [],
      durationMs: Date.now() - started,
      message: `Koneksi ke Apify gagal: ${(err as Error).message}`,
    };
  }
}
