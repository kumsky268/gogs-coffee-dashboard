import type {
  AccountUser,
  AspectKey,
  BusinessInfo,
  DashboardPayload,
  GoogleAuthStatus,
  QrScan,
  RangeKey,
  Review,
  ScrapeLog,
  Sentiment,
  SettingsPayload,
  SyncState,
  UserRole,
} from './types';

const AUTH_TOKEN_KEY = 'gogs_coffee_auth_token';

export function getAuthToken(): string {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token: string): void {
  try {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    /* abaikan */
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    /* abaikan */
  }
}

async function authedFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const token = getAuthToken();
  const headers = new Headers(init.headers ?? {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    clearAuthToken();
    window.dispatchEvent(new CustomEvent('gogs-auth-expired'));
  }
  return res;
}

export function getSseStreamUrl(): string {
  const token = getAuthToken();
  return token ? `/api/stream?token=${encodeURIComponent(token)}` : '/api/stream';
}

export interface DashboardQueryParams {
  range: RangeKey;
  search?: string;
  keyword?: string;
  sentiment?: Sentiment | null;
  aspect?: AspectKey | null;
  rating?: number | null;
  origin?: 'qr' | 'direct' | null;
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
  if (params.origin) sp.set('origin', params.origin);
  if (params.sort) sp.set('sort', params.sort);
  return sp.toString();
}

export async function fetchDashboard(params: DashboardQueryParams): Promise<DashboardPayload> {
  const res = await authedFetch(`/api/dashboard?${buildQuery(params)}`);
  if (!res.ok) throw new Error(`Gagal memuat data dashboard (${res.status})`);
  return res.json();
}

export function getExportCsvUrl(params: DashboardQueryParams): string {
  const token = getAuthToken();
  const q = buildQuery(params);
  return token ? `/api/export.csv?${q}&token=${encodeURIComponent(token)}` : `/api/export.csv?${q}`;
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
  const res = await authedFetch('/api/sync', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Sinkronisasi gagal');
  return data;
}

export async function triggerSimulation(custom?: {
  author_name?: string;
  rating?: number;
  review_text?: string;
}): Promise<{ ok: boolean; review: Review; log: ScrapeLog }> {
  const res = await authedFetch('/api/simulate', {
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
  const res = await authedFetch('/api/settings', {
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
  const res = await authedFetch('/api/apify/verify', {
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
  const res = await authedFetch('/api/apify/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ maxReviews }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal menjalankan sinkronisasi Apify');
  return data;
}

export async function loadDemoSeedApi(): Promise<{ ok: boolean; inserted: number; total: number }> {
  const res = await authedFetch('/api/demo/seed', { method: 'POST' });
  return res.json();
}

export async function clearDemoReviewsApi(): Promise<{
  ok: boolean;
  removed: number;
  removedSim: number;
  removedSeed: number;
  remainingLive: number;
}> {
  const res = await authedFetch('/api/demo/clear', { method: 'POST' });
  return res.json();
}

export async function openGoogleLoginApi(): Promise<{
  ok: boolean;
  message: string;
  status: GoogleAuthStatus;
}> {
  const res = await authedFetch('/api/auth/login', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal membuka jendela login Google');
  return data;
}

export async function clearGoogleLoginApi(): Promise<{
  ok: boolean;
  message: string;
  authStatus: GoogleAuthStatus;
}> {
  const res = await authedFetch('/api/auth/logout', { method: 'POST' });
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
  const res = await authedFetch('/api/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal mengimpor ulasan');
  return data;
}

// ---- Smart QR Welcome & Scan Tracking API ----
export async function fetchQrWelcomeInfo(): Promise<{
  ok: boolean;
  cid: string;
  business: BusinessInfo;
  targetMapsUrl: string;
  overallRating: number;
  totalReviews: number;
}> {
  const res = await fetch('/api/qr/info');
  if (!res.ok) throw new Error('Gagal memuat info QR Gogs Coffee');
  return res.json();
}

export async function recordQrScanApi(): Promise<{
  ok: boolean;
  scan: QrScan;
  targetMapsUrl: string;
}> {
  const res = await fetch('/api/qr/scan', { method: 'POST' });
  if (!res.ok) throw new Error('Gagal mencatat scan QR');
  return res.json();
}

export async function submitQrCheckinApi(payload: {
  scanId?: number | null;
  visitorName?: string | null;
}): Promise<{
  ok: boolean;
  scan: QrScan;
  targetMapsUrl: string;
}> {
  const res = await fetch('/api/qr/checkin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    keepalive: true,
  });
  if (!res.ok) throw new Error('Gagal menyimpan check-in QR');
  return res.json();
}

export async function clearQrScansApi(): Promise<{ ok: boolean; removed: number }> {
  const res = await authedFetch('/api/qr/scans', { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal mereset riwayat scan QR');
  return data;
}

// ---- Account Login, Register & User Management API ----
export async function loginAccountApi(
  username: string,
  password: string
): Promise<{ ok: true; user: AccountUser; token: string }> {
  const res = await fetch('/api/accounts/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Login gagal');
  setAuthToken(data.token);
  return data;
}

export async function registerUserAccountApi(
  username: string,
  displayName: string,
  password: string
): Promise<{ ok: true; user: AccountUser; token: string }> {
  const res = await fetch('/api/accounts/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, displayName, password }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Pendaftaran akun gagal');
  setAuthToken(data.token);
  return data;
}

export async function fetchCurrentAccountApi(): Promise<AccountUser | null> {
  if (!getAuthToken()) return null;
  const res = await authedFetch('/api/accounts/me');
  if (!res.ok) return null;
  const data = await res.json();
  return data.user ?? null;
}

export async function changePasswordApi(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; message: string }> {
  const res = await authedFetch('/api/accounts/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal mengubah password');
  return data;
}

export async function createManagedUserApi(payload: {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
}): Promise<{ ok: true; user: AccountUser }> {
  const res = await authedFetch('/api/accounts/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal membuat akun baru');
  return data;
}

export async function deleteManagedUserApi(id: number): Promise<{ ok: boolean; message: string }> {
  const res = await authedFetch(`/api/accounts/users/${id}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.message || 'Gagal menghapus akun');
  return data;
}

/**
 * Bangun 1 URL QR Terpadu menuju Halaman Sapaan (/qr):
 * 1) Jika PUBLIC_BASE_URL disetel (saat hosting domain), gunakan itu.
 * 2) Jika dibuka dari localhost saat dev & IP Wi-Fi laptop terdeteksi, otomatis gunakan IP Wi-Fi agar bisa langsung di-scan HP.
 * 3) Selain itu, gunakan origin domain aktif saat ini.
 */
export function buildSmartQrEntryUrl(settings: SettingsPayload): string {
  if (settings.publicBaseUrl?.trim()) {
    return `${settings.publicBaseUrl.trim().replace(/\/+$/, '')}/qr`;
  }
  const { protocol, hostname, port, origin } = window.location;
  if ((hostname === 'localhost' || hostname === '127.0.0.1') && settings.lanIp) {
    return `${protocol}//${settings.lanIp}${port ? `:${port}` : ''}/qr`;
  }
  return `${origin}/qr`;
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
