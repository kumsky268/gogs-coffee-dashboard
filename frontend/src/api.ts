import type {
  AspectKey,
  DashboardPayload,
  GoogleAuthStatus,
  RangeKey,
  Review,
  ScrapeLog,
  Sentiment,
  SettingsPayload,
  SyncState,
} from './types';

export interface DashboardQueryParams {
  range: RangeKey;
  search?: string;
  keyword?: string;
  sentiment?: Sentiment | null;
  aspect?: AspectKey | null;
  rating?: number | null;
  sort?: 'terbaru' | 'terlama' | 'rating_tinggi' | 'rating_rendah';
}

function buildQuery(params: DashboardQueryParams): string {
  const sp = new URLSearchParams();
  sp.set('range', params.range);
  if (params.search?.trim()) sp.set('search', params.search.trim());
  if (params.keyword?.trim()) sp.set('keyword', params.keyword.trim());
  if (params.sentiment) sp.set('sentiment', params.sentiment);
  if (params.aspect) sp.set('aspect', params.aspect);
  if (params.rating) sp.set('rating', String(params.rating));
  if (params.sort) sp.set('sort', params.sort);
  return sp.toString();
}

export async function fetchDashboard(params: DashboardQueryParams): Promise<DashboardPayload> {
  const res = await fetch(`/api/dashboard?${buildQuery(params)}`);
  if (!res.ok) throw new Error(`Gagal memuat data dashboard (${res.status})`);
  return res.json();
}

export function getExportCsvUrl(params: DashboardQueryParams): string {
  return `/api/export.csv?${buildQuery(params)}`;
}

export async function triggerManualSync(): Promise<{
  ok: boolean;
  alreadyRunning?: boolean;
  log: ScrapeLog;
  newCount: number;
  newReviews: Review[];
  seeded: boolean;
  syncState: SyncState;
}> {
  const res = await fetch('/api/sync', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Sinkronisasi gagal');
  return data;
}

export async function triggerSimulation(custom?: {
  author_name?: string;
  rating?: number;
  review_text?: string;
}): Promise<{ ok: boolean; review: Review; log: ScrapeLog }> {
  const res = await fetch('/api/simulate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(custom ?? {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal menjalankan simulasi');
  return data;
}

export async function saveSettingsApi(payload: {
  cid: string;
  qrUrl: string;
  intervalMinutes: number;
  apifyToken?: string;
  clearApifyToken?: boolean;
  apifyAutoSync?: boolean;
  syncNow?: boolean;
}): Promise<{
  ok: boolean;
  warning?: string;
  cidChanged: boolean;
  settings: SettingsPayload;
  syncState: SyncState;
  logs: ScrapeLog[];
}> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal menyimpan pengaturan');
  return data;
}

export async function verifyApifyTokenApi(token?: string): Promise<{
  ok: boolean;
  username?: string;
  email?: string;
  planName?: string;
  message: string;
}> {
  const res = await fetch('/api/apify/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(token ? { token } : {}),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Token Apify tidak valid');
  return data;
}

export async function triggerApifySyncApi(maxReviews = 15): Promise<{
  ok: boolean;
  alreadyRunning?: boolean;
  log: ScrapeLog;
  newCount: number;
  newReviews: Review[];
  syncState: SyncState;
}> {
  const res = await fetch('/api/apify/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ maxReviews }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal menjalankan sinkronisasi Apify');
  return data;
}

export async function loadDemoSeedApi(): Promise<{ ok: boolean; inserted: number; total: number }> {
  const res = await fetch('/api/demo/seed', { method: 'POST' });
  return res.json();
}

export async function clearDemoReviewsApi(): Promise<{
  ok: boolean;
  removed: number;
  removedSim: number;
  removedSeed: number;
  remainingLive: number;
}> {
  const res = await fetch('/api/demo/clear', { method: 'POST' });
  return res.json();
}

export async function openGoogleLoginApi(): Promise<{
  ok: boolean;
  message: string;
  status: GoogleAuthStatus;
}> {
  const res = await fetch('/api/auth/login', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal membuka jendela login Google');
  return data;
}

export async function clearGoogleLoginApi(): Promise<{
  ok: boolean;
  message: string;
  authStatus: GoogleAuthStatus;
}> {
  const res = await fetch('/api/auth/logout', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal menghapus sesi login Google');
  return data;
}

export async function importBulkReviewsApi(content: string): Promise<{
  ok: boolean;
  format: 'json' | 'csv' | 'teks' | 'kosong';
  found: number;
  inserted: number;
  totalLive: number;
  message: string;
}> {
  const res = await fetch('/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal mengimpor ulasan');
  return data;
}

/** Cek status jam operasional Gogs Coffee: Selasa–Minggu 17.00–02.00 WIB (Senin Tutup). */
export function getOperationalStatusWIB(now = new Date()): {
  isOpen: boolean;
  label: string;
  detail: string;
} {
  // Hitung jam & hari di zona Asia/Jakarta (UTC+7)
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const wib = new Date(utcMs + 7 * 3_600_000);
  const day = wib.getDay(); // 0=Minggu, 1=Senin, 2=Selasa..6=Sabtu
  const hour = wib.getHours();

  // Dini hari 00.00 - 01.59 merupakan lanjutan shift malam hari sebelumnya:
  // Senin 00.00-01.59 = lanjutan Minggu malam (BUKA), Selasa 00.00-01.59 = lanjutan Senin malam (TUTUP)
  if (hour < 2) {
    const prevDay = (day + 6) % 7;
    if (prevDay === 1) {
      return { isOpen: false, label: 'Tutup', detail: 'Buka Selasa pkl 17.00 WIB' };
    }
    return { isOpen: true, label: 'Sedang Buka', detail: 'Tutup pkl 02.00 WIB' };
  }

  if (day === 1) {
    return { isOpen: false, label: 'Tutup (Senin Libur)', detail: 'Buka Selasa 17.00 – 02.00 WIB' };
  }

  if (hour >= 17) {
    return { isOpen: true, label: 'Sedang Buka', detail: '17.00 – 02.00 WIB' };
  }

  return { isOpen: false, label: 'Belum Buka', detail: 'Buka hari ini 17.00 – 02.00 WIB' };
}

export function formatRelativeSync(iso: string | null | undefined): string {
  if (!iso) return 'Belum pernah';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 10) return 'Baru saja';
  if (diffSec < 60) return `${diffSec} detik lalu`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min} menit lalu`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} jam lalu`;
  return new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export const ASPECT_LABELS: Record<AspectKey, string> = {
  kopi_menu: 'Kopi & Menu',
  suasana_tempat: 'Suasana & Tempat',
  pelayanan: 'Pelayanan',
  fasilitas: 'Fasilitas (WiFi & Colokan)',
  parkir_akses: 'Parkir & Akses',
};

export const RANGE_OPTIONS: Array<{ value: RangeKey; label: string }> = [
  { value: 'all', label: 'Semua Waktu' },
  { value: '7d', label: '7 Hari Terakhir' },
  { value: '30d', label: '30 Hari Terakhir' },
  { value: '90d', label: '90 Hari Terakhir' },
  { value: '180d', label: '6 Bulan Terakhir' },
  { value: '365d', label: '1 Tahun Terakhir' },
];
