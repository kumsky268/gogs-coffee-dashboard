import fs from 'fs';
import os from 'os';
import path from 'path';
import dotenv from 'dotenv';

/** Root folder backend (berlaku baik saat jalan dari /src via tsx maupun /dist via node). */
export const BACKEND_ROOT = path.resolve(__dirname, '..');
export const PROJECT_ROOT = path.resolve(BACKEND_ROOT, '..');
export const ENV_PATH = path.join(BACKEND_ROOT, '.env');

dotenv.config({ path: ENV_PATH, quiet: true });

function intEnv(name: string, def: number): number {
  const v = parseInt(process.env[name] ?? '', 10);
  return Number.isFinite(v) && v > 0 ? v : def;
}

function boolEnv(name: string, def: boolean): boolean {
  const v = (process.env[name] ?? '').trim().toLowerCase();
  if (!v) return def;
  return !['false', '0', 'no', 'off'].includes(v);
}

export const BUSINESS = {
  name: 'Gogs Coffee',
  address:
    'Jl. Raden Saleh No.18b, RT.001/RW.009, Karang Mulya, Kec. Karang Tengah, Kota Tangerang, Banten 15157',
  shortLocation: 'Karang Tengah, Kota Tangerang',
  instagram: '@gogs.coffee',
  hoursLabel: 'Selasa–Minggu, 17.00 – 02.00 WIB (Senin Tutup)',
  openHour: 17,
  closeHour: 2,
  closedDay: 1, // 0 = Minggu, 1 = Senin
};

const defaultProfileDir = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'),
  'gogs-coffee-maps-profile'
);

export const config = {
  port: intEnv('PORT', 3001),
  dbPath: path.resolve(BACKEND_ROOT, process.env.DB_PATH?.trim() || path.join('data', 'gogs-coffee.db')),
  headless: boolEnv('HEADLESS', true),
  initialLimit: intEnv('SCRAPE_INITIAL_LIMIT', 250),
  pollLimit: intEnv('SCRAPE_POLL_LIMIT', 25),
  autoSeed: boolEnv('AUTO_SEED', true),
  debugDir: path.join(BACKEND_ROOT, 'data'),
  browserProfileDir: process.env.BROWSER_PROFILE_DIR?.trim()
    ? path.resolve(BACKEND_ROOT, process.env.BROWSER_PROFILE_DIR.trim())
    : defaultProfileDir,
};

export interface AppSettings {
  cid: string;
  qrUrl: string;
  intervalMinutes: number;
  apifyToken: string;
  apifyActorId: string;
  apifyAutoSync: boolean;
}

let settings: AppSettings = {
  cid: (process.env.GOOGLE_MAPS_CID || '14791321943305136198').trim(),
  qrUrl: (process.env.GOOGLE_REVIEW_QR_URL || '').trim(),
  intervalMinutes: intEnv('SCRAPE_INTERVAL_MINUTES', 3),
  apifyToken: (process.env.APIFY_API_TOKEN || '').trim(),
  apifyActorId: (process.env.APIFY_ACTOR_ID || 'compass~google-maps-reviews-scraper').trim(),
  apifyAutoSync: boolEnv('APIFY_AUTO_SYNC', false),
};

export function maskApiToken(token: string): string {
  const t = token.trim();
  if (!t) return '';
  if (t.length <= 12) return '••••••••';
  return `${t.slice(0, 10)}••••••••${t.slice(-4)}`;
}

export function getSettings(): AppSettings {
  return { ...settings };
}

/** Bangun URL profil Google Maps dari CID + parameter bahasa Indonesia (hl=id) & wilayah (gl=ID). */
export function buildMapsUrl(cid: string): string {
  const url = new URL('https://www.google.com/maps');
  url.searchParams.set('cid', cid);
  url.searchParams.set('hl', 'id');
  url.searchParams.set('gl', 'ID');
  return url.toString();
}

export const DEFAULT_GOGS_CID = '14791321943305136198';
export const DEFAULT_GOGS_PLACE_ID = 'ChIJrXvqvbb5aS4RRqgkjfBURc0';

/** Konversi pasangan hex Feature ID (0x...:0x... dari URL Google Maps) menjadi Google Place ID (ChIJ...). */
export function placeIdFromMapsUrl(placeUrl?: string | null): string | null {
  if (!placeUrl) return null;
  const m = placeUrl.match(/0x([0-9a-fA-F]{8,16}):0x([0-9a-fA-F]{8,16})/);
  if (!m) return null;
  try {
    const cellId = BigInt(`0x${m[1]}`);
    const fprint = BigInt(`0x${m[2]}`);
    const buf = Buffer.alloc(20);
    buf[0] = 0x0a;
    buf[1] = 0x12;
    buf[2] = 0x09;
    buf.writeBigUInt64LE(cellId, 3);
    buf[11] = 0x11;
    buf.writeBigUInt64LE(fprint, 12);
    return buf.toString('base64url');
  } catch {
    return null;
  }
}

/** Bangun link langsung ke dialog Tulis Ulasan (bintang 1-5) Google dari Place ID. */
export function buildDirectWriteReviewUrl(placeId: string): string {
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId)}`;
}

/**
 * Target akhir setelah scan QR:
 * 1) GOOGLE_REVIEW_QR_URL jika diisi manual
 * 2) Link langsung Tulis Ulasan (writereview?placeid=ChIJ...) dari Place ID profil/CID
 * 3) Fallback ke URL profil Maps dari CID
 */
export function getQrTargetUrl(s: AppSettings = settings, placeUrl?: string | null): string {
  if (s.qrUrl) return s.qrUrl;
  const placeId =
    placeIdFromMapsUrl(placeUrl) ?? (s.cid === DEFAULT_GOGS_CID ? DEFAULT_GOGS_PLACE_ID : null);
  if (placeId) return buildDirectWriteReviewUrl(placeId);
  return buildMapsUrl(s.cid);
}

/** Deteksi IPv4 LAN aktif (Wi-Fi/Ethernet) agar QR lokal bisa langsung di-scan dari HP di jaringan yang sama. */
export function getLanIp(): string | null {
  const nets = os.networkInterfaces();
  const candidates: Array<{ ip: string; score: number }> = [];
  for (const [name, list] of Object.entries(nets)) {
    if (!list) continue;
    const lower = name.toLowerCase();
    // Abaikan adapter virtual (WSL, Hyper-V, VirtualBox, Docker, VPN)
    if (/vethernet|wsl|docker|vbox|virtual|vmware|loopback|tailscale|zerotier/i.test(lower)) continue;
    for (const iface of list) {
      if (iface.family !== 'IPv4' || iface.internal) continue;
      let score = 1;
      if (/wi-?fi|wlan|wireless/i.test(lower)) score += 3;
      if (iface.address.startsWith('192.168.')) score += 2;
      else if (iface.address.startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(iface.address)) score += 1;
      candidates.push({ ip: iface.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0]?.ip ?? null;
}

export function getPublicBaseUrl(): string {
  return (process.env.PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
}

/** Tulis ulang nilai tertentu di file .env tanpa menghapus baris lain/komentar. */
function persistEnv(values: Record<string, string>): void {
  const content = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '';
  const lines = content.length ? content.split(/\r?\n/) : [];
  while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
  for (const [key, value] of Object.entries(values)) {
    const re = new RegExp(`^\\s*${key}\\s*=`);
    const idx = lines.findIndex((l) => re.test(l));
    const line = `${key}=${value}`;
    if (idx >= 0) lines[idx] = line;
    else lines.push(line);
  }
  fs.writeFileSync(ENV_PATH, lines.join('\r\n') + '\r\n', 'utf8');
}

export function updateSettings(patch: Partial<AppSettings>): { settings: AppSettings; warning?: string } {
  settings = { ...settings, ...patch };
  process.env.GOOGLE_MAPS_CID = settings.cid;
  process.env.GOOGLE_REVIEW_QR_URL = settings.qrUrl;
  process.env.SCRAPE_INTERVAL_MINUTES = String(settings.intervalMinutes);
  process.env.APIFY_API_TOKEN = settings.apifyToken;
  process.env.APIFY_ACTOR_ID = settings.apifyActorId;
  process.env.APIFY_AUTO_SYNC = String(settings.apifyAutoSync);
  try {
    persistEnv({
      GOOGLE_MAPS_CID: settings.cid,
      GOOGLE_REVIEW_QR_URL: settings.qrUrl,
      SCRAPE_INTERVAL_MINUTES: String(settings.intervalMinutes),
      APIFY_API_TOKEN: settings.apifyToken,
      APIFY_ACTOR_ID: settings.apifyActorId,
      APIFY_AUTO_SYNC: String(settings.apifyAutoSync),
    });
    return { settings: getSettings() };
  } catch (err) {
    return {
      settings: getSettings(),
      warning: `Pengaturan aktif, tetapi gagal menulis file .env (${(err as Error).message}). Perubahan hanya berlaku sampai server dimatikan.`,
    };
  }
}
