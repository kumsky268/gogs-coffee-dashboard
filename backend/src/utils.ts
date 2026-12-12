import crypto from 'crypto';
import type { RangeKey } from './types';

const UNIT_MS: Record<string, number> = {
  detik: 1000, second: 1000,
  menit: 60_000, minute: 60_000,
  jam: 3_600_000, hour: 3_600_000,
  hari: 86_400_000, day: 86_400_000,
  minggu: 7 * 86_400_000, week: 7 * 86_400_000, pekan: 7 * 86_400_000,
  bulan: 30 * 86_400_000, month: 30 * 86_400_000,
  tahun: 365 * 86_400_000, year: 365 * 86_400_000,
};

/**
 * Konversi waktu relatif Google Maps ("2 hari lalu", "seminggu lalu", "a month ago", "Diedit 3 bulan lalu")
 * menjadi estimasi tanggal publikasi (ISO).
 */
export function relativeToDate(relative: string, base: Date = new Date()): Date {
  const s = (relative || '').toLowerCase().replace(/diedit|edited|di google|on google/g, '').trim();
  if (!s || /baru saja|just now|sekarang/.test(s)) return base;
  const m = s.match(/(\d+|se|sebuah|satu|a|an|one)\s*-?\s*(detik|menit|jam|hari|minggu|pekan|bulan|tahun|seconds?|minutes?|hours?|days?|weeks?|months?|years?)/);
  if (!m) {
    const glued = s.match(/^se(menit|jam|hari|minggu|bulan|tahun)/); // "seminggu", "sebulan", "setahun"
    if (glued) return new Date(base.getTime() - UNIT_MS[glued[1]]);
    return base;
  }
  const qty = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : 1;
  const unit = m[2].replace(/s$/, '');
  const ms = UNIT_MS[unit] ?? 0;
  return new Date(base.getTime() - qty * ms);
}

/** Format waktu relatif Bahasa Indonesia dari tanggal (dipakai untuk data seed/simulasi). */
export function dateToRelative(date: Date, base: Date = new Date()): string {
  const diff = Math.max(0, base.getTime() - date.getTime());
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'Baru saja';
  if (min < 60) return `${min} menit lalu`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 7) return d === 1 ? 'sehari lalu' : `${d} hari lalu`;
  const w = Math.floor(d / 7);
  if (d < 30) return w === 1 ? 'seminggu lalu' : `${w} minggu lalu`;
  const mo = Math.floor(d / 30);
  if (d < 365) return mo === 1 ? 'sebulan lalu' : `${mo} bulan lalu`;
  const y = Math.floor(d / 365);
  return y === 1 ? 'setahun lalu' : `${y} tahun lalu`;
}

/** Hash SHA-256 untuk deduplikasi ulasan yang tidak punya data-review-id. */
export function reviewHash(author: string, rating: number, text: string): string {
  // Catatan: waktu relatif ("2 hari lalu") sengaja TIDAK dimasukkan ke hash karena nilainya berubah
  // seiring waktu — jika dimasukkan, ulasan yang sama akan dianggap baru pada polling berikutnya.
  const base = `${author.trim().toLowerCase()}|${rating}|${text.trim().toLowerCase().replace(/\s+/g, ' ')}`;
  return 'h_' + crypto.createHash('sha256').update(base).digest('hex').slice(0, 40);
}

export const RANGE_DAYS: Record<RangeKey, number | null> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '180d': 180,
  '365d': 365,
  all: null,
};

export function parseRange(v: unknown): RangeKey {
  const s = String(v ?? 'all');
  return (s in RANGE_DAYS ? s : 'all') as RangeKey;
}

export function rangeSince(range: RangeKey, now = new Date()): Date | null {
  const days = RANGE_DAYS[range];
  if (!days) return null;
  return new Date(now.getTime() - days * 86_400_000);
}

export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
