/**
 * Parser multi-format untuk mengimpor seluruh ulasan Google Maps secara massal:
 * 1) JSON Array (dari skrip ekstraktor DOM browser / file JSON)
 * 2) CSV (header Bahasa Indonesia atau Inggris)
 * 3) Teks Copy-Paste langsung (Ctrl+A -> Ctrl+C) dari panel Ulasan Google Maps
 */
import type { RawReview } from './types';
import { reviewHash } from './utils';

const RELATIVE_TIME_LINE_RE =
  /^(?:diedit\s+|edited\s+)?(?:baru saja|just now|(?:se|\d+\s+)(?:detik|menit|jam|hari|minggu|pekan|bulan|tahun)\s+(?:yang\s+)?lalu|se(?:menit|jam|hari|minggu|bulan|tahun)\s+(?:yang\s+)?lalu|(?:a|an|\d+)\s+(?:second|minute|hour|day|week|month|year)s?\s+ago)$/i;

const BADGE_LINE_RE =
  /^(?:local guide(?:\s*[·•-]\s*.*)?|\d[\d.,]*\s*(?:ulasan|reviews?)(?:\s*[·•-]\s*\d[\d.,]*\s*(?:foto|photos?))?|\d[\d.,]*\s*(?:foto|photos?))$/i;

const NOISE_LINE_RE =
  /^(?:suka|bagikan|like|share|baru|new|lainnya|more|lihat terjemahan|diterjemahkan oleh google|lihat asli.*|see translation|translated by google|\+\d+|.*|.*|.*)$/i;

const SUBRATING_RE = /^(?:makanan|layanan|suasana|food|service|atmosphere)\s*:\s*([1-5])\b/i;

const HEADER_IGNORE_RE =
  /^(?:ringkasan|ulasan|tentang|tulis ulasan|urutkan|semua|paling relevan|terbaru|rating tertinggi|rating terendah|telusuri ulasan|ulasan tidak diverifikasi.*|anda melihat tampilan terbatas.*)$/i;

const STAR_WORD_MAP: Record<string, number> = {
  ONE: 1,
  TWO: 2,
  THREE: 3,
  FOUR: 4,
  FIVE: 5,
};

function clampRating(n: unknown, fallback = 5): number {
  if (typeof n === 'string' && STAR_WORD_MAP[n.trim().toUpperCase()]) {
    return STAR_WORD_MAP[n.trim().toUpperCase()];
  }
  const num = Number(n);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(5, Math.max(1, Math.round(num)));
}

/** 1. Parse format JSON Array (termasuk format resmi Google Takeout / Google Business Profile reviews.json) */
function tryParseJson(raw: string): RawReview[] | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('[') && !trimmed.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(trimmed);
    const arr: unknown[] = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.reviews)
        ? parsed.reviews
        : [];
    if (!arr.length) return null;
    const out: RawReview[] = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      const o = item as Record<string, unknown>;
      const reviewerObj =
        o.reviewer && typeof o.reviewer === 'object'
          ? (o.reviewer as Record<string, unknown>)
          : null;
      const replyObj =
        o.reviewReply && typeof o.reviewReply === 'object'
          ? (o.reviewReply as Record<string, unknown>)
          : null;

      const author = String(
        o.author_name ??
          reviewerObj?.displayName ??
          o.author ??
          o.nama ??
          o.name ??
          'Pengguna Google'
      ).trim();
      const text = String(o.review_text ?? o.comment ?? o.text ?? o.ulasan ?? '').trim();
      const rating = clampRating(o.rating ?? o.starRating ?? o.stars ?? o.bintang ?? 5, 5);
      const time = String(
        o.relative_time ?? o.createTime ?? o.updateTime ?? o.time ?? o.waktu ?? 'Baru saja'
      ).trim();
      const badge = o.author_badge ?? o.badge ?? null;
      const photo = o.author_photo ?? reviewerObj?.profilePhotoUrl ?? o.photo ?? null;
      const reply = o.owner_reply ?? replyObj?.comment ?? o.reply ?? null;
      const rawId =
        typeof o.review_id === 'string' && o.review_id.trim()
          ? o.review_id.startsWith('gm_') || o.review_id.startsWith('h_')
            ? o.review_id
            : `gm_${o.review_id}`
          : typeof o.reviewId === 'string' && o.reviewId.trim()
            ? `gm_${o.reviewId.trim()}`
            : typeof o.id === 'string' && o.id.trim()
              ? `gm_${o.id.trim()}`
              : reviewHash(author, rating, text);

      out.push({
        review_id: rawId,
        author_name: author,
        author_badge: badge ? String(badge).trim() : null,
        author_photo: photo ? String(photo).trim() : null,
        rating,
        review_text: text,
        relative_time: time,
        owner_reply: reply ? String(reply).trim() : null,
      });
    }
    return out.length ? out : null;
  } catch {
    return null;
  }
}

/** Tokenizer CSV sederhana yang mendukung tanda kutip multiline dan pemisah koma / titik koma */
function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let curRow: string[] = [];
  let curField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          curField += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        curField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      curRow.push(curField.trim());
      curField = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      curRow.push(curField.trim());
      if (curRow.some((c) => c.length > 0)) rows.push(curRow);
      curRow = [];
      curField = '';
    } else {
      curField += ch;
    }
  }
  curRow.push(curField.trim());
  if (curRow.some((c) => c.length > 0)) rows.push(curRow);
  return rows;
}

/** 2. Parse format CSV */
function tryParseCsv(raw: string): RawReview[] | null {
  const clean = raw.replace(/^\uFEFF/, '').trim();
  const firstLine = clean.split(/\r?\n/)[0] || '';
  if (!firstLine.includes(',') && !firstLine.includes(';')) {
    return null;
  }
  if (!/(nama|author|pengulas|rating|bintang|stars|ulasan|review|text)/i.test(firstLine)) {
    return null;
  }
  const delimiter = firstLine.split(';').length > firstLine.split(',').length ? ';' : ',';
  const rows = parseCsvRows(clean, delimiter);
  if (rows.length < 2 || rows[0].length < 2) return null;

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9_]/g, '_'));
  const findCol = (patterns: RegExp[]) => headers.findIndex((h) => patterns.some((p) => p.test(h)));

  const idxAuthor = findCol([/author_name|nama|author|pengulas|name/]);
  const idxRating = findCol([/^rating$|bintang|star|skor_bintang/]);
  const idxText = findCol([/review_text|^ulasan$|komentar|text|isi/]);
  const idxTime = findCol([/relative_time|waktu|tanggal|time|date/]);
  const idxBadge = findCol([/badge|local_guide/]);
  const idxId = findCol([/^review_id$|^id$/]);

  if (idxAuthor < 0 && idxText < 0) return null;

  const out: RawReview[] = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const author = (idxAuthor >= 0 ? row[idxAuthor] : '') || 'Pengguna Google';
    const text = idxText >= 0 ? row[idxText] ?? '' : '';
    const rating = clampRating(idxRating >= 0 ? row[idxRating] : 5, 5);
    const time = (idxTime >= 0 ? row[idxTime] : '') || 'Baru saja';
    const badge = idxBadge >= 0 && row[idxBadge] ? row[idxBadge] : null;
    const id = idxId >= 0 && row[idxId] ? row[idxId] : reviewHash(author, rating, text);
    out.push({
      review_id: id,
      author_name: author,
      author_badge: badge,
      author_photo: null,
      rating,
      review_text: text,
      relative_time: time,
      owner_reply: null,
    });
  }
  return out.length ? out : null;
}

/** 3. Parse teks Copy-Paste langsung dari tab Ulasan Google Maps */
function parsePastedGoogleMapsText(raw: string): RawReview[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.replace(/[\uE000-\uF8FF]/g, '').replace(/\s+/g, ' ').trim())
    .filter((l) => l.length > 0);

  // Cari seluruh indeks baris yang merupakan penanda waktu relatif ("3 bulan lalu", "setahun lalu", dst.)
  const timeIndices: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (RELATIVE_TIME_LINE_RE.test(lines[i])) {
      timeIndices.push(i);
    }
  }

  const out: RawReview[] = [];

  for (let t = 0; t < timeIndices.length; t++) {
    const timeIdx = timeIndices[t];
    const nextTimeIdx = t + 1 < timeIndices.length ? timeIndices[t + 1] : lines.length;
    const relativeTime = lines[timeIdx];

    // Telusuri 1-3 baris di atas timeIdx untuk menemukan badge & nama pengulas
    let author = 'Pengguna Google';
    let badge: string | null = null;
    let explicitRating: number | null = null;

    let cursor = timeIdx - 1;
    while (cursor >= Math.max(0, timeIdx - 4)) {
      const candidate = lines[cursor];
      const starMatch =
        candidate.match(/^([1-5])\s*(?:bintang|stars?|\/\s*5)$/i) ||
        (candidate.match(/^[★⭐]+$/) ? [candidate, String(candidate.length)] : null);
      if (starMatch) {
        explicitRating = clampRating(starMatch[1], 5);
        cursor--;
        continue;
      }
      if (!badge && BADGE_LINE_RE.test(candidate)) {
        badge = candidate;
        cursor--;
        continue;
      }
      if (!HEADER_IGNORE_RE.test(candidate) && !NOISE_LINE_RE.test(candidate)) {
        author = candidate;
      }
      break;
    }

    // Batas bawah teks ulasan ini adalah sebelum header pengulas berikutnya (1-3 baris sebelum nextTimeIdx)
    let bodyEnd = nextTimeIdx;
    if (t + 1 < timeIndices.length) {
      let back = nextTimeIdx - 1;
      if (back > timeIdx && BADGE_LINE_RE.test(lines[back])) back--;
      if (back > timeIdx) back--; // baris nama pengulas berikutnya
      bodyEnd = Math.max(timeIdx + 1, back + 1);
    }

    const textParts: string[] = [];
    const subRatings: number[] = [];
    let ownerReply: string | null = null;
    let inOwnerReply = false;

    for (let k = timeIdx + 1; k < bodyEnd; k++) {
      const line = lines[k];
      if (NOISE_LINE_RE.test(line) || HEADER_IGNORE_RE.test(line)) continue;
      if (/^(?:respons dari pemilik|response from the owner)/i.test(line)) {
        inOwnerReply = true;
        continue;
      }
      const sub = line.match(SUBRATING_RE);
      if (sub) {
        subRatings.push(parseInt(sub[1], 10));
        continue;
      }
      if (/^(?:jenis makanan|harga per orang|parkir|meal type|price per person)/i.test(line)) {
        continue;
      }
      if (inOwnerReply) {
        if (!RELATIVE_TIME_LINE_RE.test(line)) {
          ownerReply = ownerReply ? `${ownerReply} ${line}` : line;
        }
      } else {
        textParts.push(line);
      }
    }

    const reviewText = textParts.join(' ').trim();
    const rating =
      explicitRating ??
      (subRatings.length
        ? clampRating(subRatings.reduce((a, b) => a + b, 0) / subRatings.length, 5)
        : 5);

    out.push({
      review_id: reviewHash(author, rating, `${reviewText}|${relativeTime}`),
      author_name: author,
      author_badge: badge,
      author_photo: null,
      rating,
      review_text: reviewText,
      relative_time: relativeTime,
      owner_reply: ownerReply,
    });
  }

  return out;
}

export function parseImportedReviews(rawInput: string): {
  format: 'json' | 'csv' | 'teks' | 'kosong';
  reviews: RawReview[];
} {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return { format: 'kosong', reviews: [] };

  const fromJson = tryParseJson(trimmed);
  if (fromJson) return { format: 'json', reviews: fromJson };

  const fromCsv = tryParseCsv(trimmed);
  if (fromCsv) return { format: 'csv', reviews: fromCsv };

  const fromText = parsePastedGoogleMapsText(trimmed);
  return { format: 'teks', reviews: fromText };
}
