import fs from 'fs';
import path from 'path';
import cors from 'cors';
import express from 'express';
import { buildAnalytics, filterReviews, reviewsToCsv, type ReviewFilter } from './analytics';
import { verifyApifyToken } from './apify';
import {
  clearGoogleAuthProfile,
  getGoogleAuthStatus,
  openGoogleLoginWindow,
} from './browser-auth';
import {
  BUSINESS,
  PROJECT_ROOT,
  buildMapsUrl,
  config,
  getLanIp,
  getPublicBaseUrl,
  getQrTargetUrl,
  getSettings,
  maskApiToken,
  updateSettings,
} from './config';
import { clearQrScans, countReviews, deleteBySource, getLogs, getProfile, recordQrScan, updateQrCheckin } from './db';
import {
  getSyncState,
  importBulkReviews,
  restartScheduler,
  runDirectApifySync,
  runSync,
  seedDemoReviews,
  simulateNewReview,
  startScheduler,
} from './scheduler';
import { ASPECT_KEYS } from './sentiment';
import { broadcast, clientCount, sseHandler } from './sse';
import type { AspectKey, Sentiment, UserRole } from './types';
import {
  authenticateAccount,
  changeAccountPassword,
  createAccount,
  deleteAccountById,
  listAccounts,
  requireAdmin,
  requireAuth,
  type AuthedRequest,
} from './user-auth';
import { parseRange } from './utils';

const app = express();
app.use(cors());
app.use(express.json({ limit: '15mb' }));

function parseFilter(query: Record<string, unknown>): ReviewFilter {
  const sentimentRaw = String(query.sentiment ?? '').toLowerCase();
  const sentiment: Sentiment | null =
    sentimentRaw === 'positif' || sentimentRaw === 'netral' || sentimentRaw === 'negatif'
      ? sentimentRaw
      : null;

  const aspectRaw = String(query.aspect ?? '');
  const aspect: AspectKey | null = ASPECT_KEYS.includes(aspectRaw as AspectKey)
    ? (aspectRaw as AspectKey)
    : null;

  const ratingNum = parseInt(String(query.rating ?? ''), 10);
  const rating = ratingNum >= 1 && ratingNum <= 5 ? ratingNum : null;

  const sortRaw = String(query.sort ?? 'terbaru');
  const sort: ReviewFilter['sort'] =
    sortRaw === 'terlama' || sortRaw === 'rating_tinggi' || sortRaw === 'rating_rendah'
      ? sortRaw
      : 'terbaru';

  const originRaw = String(query.origin ?? '').toLowerCase();
  const origin: ReviewFilter['origin'] =
    originRaw === 'qr' || originRaw === 'direct' ? originRaw : null;

  return {
    range: parseRange(query.range),
    search: typeof query.search === 'string' ? query.search : '',
    keyword: typeof query.keyword === 'string' ? query.keyword : '',
    sentiment,
    aspect,
    rating,
    origin,
    sort,
  };
}

function buildSettingsPayload(isAdmin = true) {
  const s = getSettings();
  const profile = getProfile(s.cid);
  return {
    cid: s.cid,
    qrUrl: s.qrUrl,
    intervalMinutes: s.intervalMinutes,
    mapsUrl: buildMapsUrl(s.cid),
    qrTargetUrl: getQrTargetUrl(s, profile?.place_url),
    apifyConfigured: Boolean(s.apifyToken),
    apifyTokenMasked: isAdmin ? maskApiToken(s.apifyToken) : '',
    apifyActorId: s.apifyActorId,
    apifyAutoSync: s.apifyAutoSync,
    lanIp: getLanIp(),
    publicBaseUrl: getPublicBaseUrl(),
    business: BUSINESS,
  };
}

// ---- Health Check (Publik) ----
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'gogs-coffee-review-backend',
    sseClients: clientCount(),
  });
});

// ---- Akun Pengguna & Login RBAC (Admin vs User) ----
app.post('/api/accounts/login', (req, res) => {
  const body = (req.body ?? {}) as { username?: string; password?: string };
  const result = authenticateAccount(String(body.username ?? ''), String(body.password ?? ''));
  if (!result.ok) {
    res.status(401).json(result);
    return;
  }
  res.json(result);
});

app.post('/api/accounts/register', (req, res) => {
  const body = (req.body ?? {}) as { username?: string; displayName?: string; password?: string };
  // Registrasi publik selalu mendapat role 'user' (Viewer)
  const result = createAccount({
    username: String(body.username ?? ''),
    displayName: String(body.displayName ?? ''),
    password: String(body.password ?? ''),
    role: 'user',
  });
  if (!result.ok) {
    res.status(400).json(result);
    return;
  }
  res.json(result);
});

app.get('/api/accounts/me', requireAuth, (req: AuthedRequest, res) => {
  res.json({ ok: true, user: req.authUser });
});

app.post('/api/accounts/change-password', requireAuth, (req: AuthedRequest, res) => {
  const body = (req.body ?? {}) as { currentPassword?: string; newPassword?: string };
  const result = changeAccountPassword(
    req.authUser!.id,
    String(body.currentPassword ?? ''),
    String(body.newPassword ?? '')
  );
  res.status(result.ok ? 200 : 400).json(result);
});

app.get('/api/accounts/users', requireAdmin, (_req, res) => {
  res.json({ ok: true, users: listAccounts() });
});

app.post('/api/accounts/users', requireAdmin, (req, res) => {
  const body = (req.body ?? {}) as {
    username?: string;
    displayName?: string;
    password?: string;
    role?: UserRole;
  };
  const role: UserRole = body.role === 'admin' ? 'admin' : 'user';
  const result = createAccount({
    username: String(body.username ?? ''),
    displayName: String(body.displayName ?? ''),
    password: String(body.password ?? ''),
    role,
  });
  res.status(result.ok ? 200 : 400).json(result);
});

app.delete('/api/accounts/users/:id', requireAdmin, (req: AuthedRequest, res) => {
  const targetId = parseInt(String(req.params.id ?? ''), 10);
  if (!Number.isFinite(targetId)) {
    res.status(400).json({ ok: false, message: 'ID akun tidak valid.' });
    return;
  }
  const result = deleteAccountById(targetId, req.authUser!.id);
  res.status(result.ok ? 200 : 400).json(result);
});

// ---- Real-Time SSE Endpoint (Wajib Login User/Admin) ----
app.get('/api/stream', requireAuth, (req: AuthedRequest, res) => {
  const isAdmin = req.authUser?.role === 'admin';
  sseHandler(req, res, () => ({
    connectedAt: new Date().toISOString(),
    syncState: getSyncState(),
    settings: buildSettingsPayload(isAdmin),
  }));
});

// ---- Endpoint Utama Dashboard (Analytics + Reviews + Settings + Logs) ----
app.get('/api/dashboard', requireAuth, (req: AuthedRequest, res) => {
  const isAdmin = req.authUser?.role === 'admin';
  const filter = parseFilter(req.query as Record<string, unknown>);
  const { cid } = getSettings();
  const analytics = buildAnalytics(filter);
  const reviews = filterReviews(cid, filter);
  res.json({
    analytics,
    reviews,
    settings: buildSettingsPayload(isAdmin),
    syncState: getSyncState(),
    authStatus: isAdmin ? getGoogleAuthStatus() : undefined,
    logs: getLogs(5),
    users: isAdmin ? listAccounts() : undefined,
  });
});

// ---- Daftar Ulasan Terfilter ----
app.get('/api/reviews', requireAuth, (req, res) => {
  const filter = parseFilter(req.query as Record<string, unknown>);
  const { cid } = getSettings();
  const reviews = filterReviews(cid, filter);
  res.json({ total: reviews.length, reviews });
});

// ---- Unduh Laporan CSV ----
app.get('/api/export.csv', requireAuth, (req, res) => {
  const filter = parseFilter(req.query as Record<string, unknown>);
  const { cid } = getSettings();
  const reviews = filterReviews(cid, filter);
  const csv = reviewsToCsv(reviews);
  const stamp = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="laporan-ulasan-gogs-coffee-${stamp}.csv"`);
  res.send(csv);
});

// ---- Trigger Scraping Manual ("Sync Sekarang" / Full Sync — Khusus Admin) ----
app.post('/api/sync', requireAdmin, async (req, res) => {
  try {
    const forceFull = Boolean((req.body as { full?: boolean } | undefined)?.full ?? true);
    const result = await runSync('manual', forceFull);
    res.json({
      ok: result.log.status === 'sukses',
      alreadyRunning: Boolean(result.alreadyRunning),
      log: result.log,
      newCount: result.newReviews.length,
      newReviews: result.newReviews,
      seeded: result.seeded,
      syncState: getSyncState(),
    });
  } catch (err) {
    res.status(500).json({
      ok: false,
      message: (err as Error).message,
    });
  }
});

// ---- Sesi Login Akun Google (Khusus Admin) ----
app.get('/api/auth/status', requireAdmin, (_req, res) => {
  res.json({ ok: true, authStatus: getGoogleAuthStatus() });
});

app.post('/api/auth/login', requireAdmin, (_req, res) => {
  const { cid } = getSettings();
  const result = openGoogleLoginWindow(cid, () => {
    broadcast('auth-updated', { authStatus: getGoogleAuthStatus() });
    console.log('[AUTH] Jendela login Google ditutup — menjalankan Full Sync seluruh ulasan...');
    runSync('manual', true).catch((err) => console.error('[AUTH:full-sync]', err));
  });
  broadcast('auth-updated', { authStatus: result.status });
  res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/auth/logout', requireAdmin, (_req, res) => {
  const result = clearGoogleAuthProfile();
  const authStatus = getGoogleAuthStatus();
  broadcast('auth-updated', { authStatus });
  res.status(result.ok ? 200 : 400).json({ ...result, authStatus });
});

// ---- Smart Hybrid Apify Endpoints (Khusus Admin) ----
app.post('/api/apify/verify', requireAdmin, async (req, res) => {
  const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : undefined;
  const result = await verifyApifyToken(rawToken);
  res.status(result.ok ? 200 : 400).json(result);
});

app.post('/api/apify/sync', requireAdmin, async (req, res) => {
  const maxReviews = Number(req.body?.maxReviews ?? 15) || 15;
  const result = await runDirectApifySync(maxReviews);
  res.status(result.ok || result.alreadyRunning ? 200 : 400).json({
    ok: result.ok,
    alreadyRunning: Boolean(result.alreadyRunning),
    log: result.log,
    newCount: result.newReviews.length,
    newReviews: result.newReviews,
    syncState: getSyncState(),
  });
});

// ---- Smart QR Visitor Welcome & Scan Tracking Endpoints ----
app.get('/api/qr/info', (_req, res) => {
  const s = getSettings();
  const profile = getProfile(s.cid);
  res.json({
    ok: true,
    cid: s.cid,
    business: BUSINESS,
    targetMapsUrl: getQrTargetUrl(s, profile?.place_url),
    overallRating: profile?.rating ?? 4.7,
    totalReviews: profile?.total_reviews ?? countReviews(s.cid),
  });
});

app.post('/api/qr/scan', (req, res) => {
  const s = getSettings();
  const profile = getProfile(s.cid);
  const ua = String(req.headers['user-agent'] ?? '');
  const scan = recordQrScan(s.cid, ua);
  broadcast('qr-updated', {
    type: 'scan',
    scan,
  });
  res.json({
    ok: true,
    scan,
    targetMapsUrl: getQrTargetUrl(s, profile?.place_url),
  });
});

app.post('/api/qr/checkin', (req, res) => {
  const s = getSettings();
  const profile = getProfile(s.cid);
  const body = (req.body ?? {}) as { scanId?: number | null; visitorName?: string | null };
  const ua = String(req.headers['user-agent'] ?? '');
  const scan = updateQrCheckin(
    s.cid,
    typeof body.scanId === 'number' ? body.scanId : null,
    typeof body.visitorName === 'string' ? body.visitorName : null,
    ua
  );
  broadcast('qr-updated', {
    type: 'checkin',
    scan,
  });
  res.json({
    ok: true,
    scan,
    targetMapsUrl: getQrTargetUrl(s, profile?.place_url),
  });
});

app.delete('/api/qr/scans', requireAdmin, (_req, res) => {
  const s = getSettings();
  const removed = clearQrScans(s.cid);
  broadcast('qr-updated', {
    type: 'cleared',
    removed,
  });
  res.json({ ok: true, removed });
});

// ---- Import Massal Ulasan (Khusus Admin) ----
app.post('/api/import', requireAdmin, (req, res) => {
  const content = String((req.body as { content?: unknown } | undefined)?.content ?? '');
  const result = importBulkReviews(content);
  res.status(result.ok ? 200 : 400).json(result);
});

// ---- Simulasi Ulasan Baru (Khusus Admin) ----
app.post('/api/simulate', requireAdmin, (req, res) => {
  const body = (req.body ?? {}) as {
    author_name?: string;
    rating?: number;
    review_text?: string;
  };
  const { review, log } = simulateNewReview(body);
  res.json({
    ok: true,
    review,
    log,
  });
});

// ---- Opsional: Muat / Bersihkan Data Demo & Simulasi (Khusus Admin) ----
app.post('/api/demo/seed', requireAdmin, (_req, res) => {
  const { cid } = getSettings();
  const inserted = seedDemoReviews(cid, 'Data demo dimuat dari menu Pengaturan');
  res.json({ ok: true, inserted, total: countReviews(cid) });
});

app.post('/api/demo/clear', requireAdmin, (_req, res) => {
  const { cid } = getSettings();
  const removedSim = deleteBySource(cid, 'simulasi');
  const removedSeed = deleteBySource(cid, 'seed');
  broadcast('sync-complete', {
    log: null,
    newCount: 0,
    isInitial: false,
    seeded: false,
    syncState: getSyncState(),
  });
  res.json({
    ok: true,
    removed: removedSim + removedSeed,
    removedSim,
    removedSeed,
    remainingLive: countReviews(cid, 'live'),
  });
});

// ---- Pengaturan Dinamis (Tanpa Restart Server) ----
app.get('/api/settings', requireAuth, (req: AuthedRequest, res) => {
  const isAdmin = req.authUser?.role === 'admin';
  res.json({
    settings: buildSettingsPayload(isAdmin),
    syncState: getSyncState(),
    authStatus: isAdmin ? getGoogleAuthStatus() : undefined,
    logs: getLogs(5),
  });
});

app.put('/api/settings', requireAdmin, (req, res) => {
  const body = (req.body ?? {}) as {
    cid?: string;
    qrUrl?: string;
    intervalMinutes?: number;
    apifyToken?: string;
    clearApifyToken?: boolean;
    apifyAutoSync?: boolean;
    syncNow?: boolean;
  };
  const prev = getSettings();
  const cid = typeof body.cid === 'string' && body.cid.trim() ? body.cid.trim() : prev.cid;
  if (!/^\d{5,30}$/.test(cid)) {
    res.status(400).json({
      ok: false,
      message: 'GOOGLE_MAPS_CID harus berupa angka CID Google Maps yang valid (contoh: 14791321943305136198).',
    });
    return;
  }

  const qrUrl = typeof body.qrUrl === 'string' ? body.qrUrl.trim() : prev.qrUrl;
  if (qrUrl && !/^https?:\/\//i.test(qrUrl)) {
    res.status(400).json({
      ok: false,
      message: 'GOOGLE_REVIEW_QR_URL harus diawali http:// atau https:// (atau kosongkan untuk fallback otomatis ke CID).',
    });
    return;
  }

  const intervalNum = Number(body.intervalMinutes ?? prev.intervalMinutes);
  const intervalMinutes = Number.isFinite(intervalNum)
    ? Math.min(120, Math.max(1, Math.round(intervalNum)))
    : prev.intervalMinutes;

  let apifyToken = prev.apifyToken;
  if (body.clearApifyToken) {
    apifyToken = '';
  } else if (typeof body.apifyToken === 'string' && body.apifyToken.trim()) {
    apifyToken = body.apifyToken.trim();
  }

  const apifyAutoSync =
    body.clearApifyToken
      ? false
      : typeof body.apifyAutoSync === 'boolean'
        ? body.apifyAutoSync
        : prev.apifyAutoSync;

  const { warning } = updateSettings({
    cid,
    qrUrl,
    intervalMinutes,
    apifyToken,
    apifyAutoSync,
  });
  restartScheduler();

  const cidChanged = cid !== prev.cid;
  if (cidChanged || body.syncNow) {
    runSync('manual').catch((err) => console.error('[SETTINGS:sync]', err));
  }

  res.json({
    ok: true,
    warning,
    cidChanged,
    settings: buildSettingsPayload(),
    syncState: getSyncState(),
    logs: getLogs(5),
  });
});

// ---- Serve Frontend Build di Production (jika ada) ----
const frontendDist = path.join(PROJECT_ROOT, 'frontend', 'dist');
if (fs.existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(frontendDist, 'index.html'));
  });
}

app.listen(config.port, () => {
  const s = getSettings();
  console.log(`\n============================================================`);
  console.log(`  Gogs Coffee — Backend Review Real-Time`);
  console.log(`  Server   : http://localhost:${config.port}`);
  console.log(`  SSE      : http://localhost:${config.port}/api/stream`);
  console.log(`  CID      : ${s.cid}`);
  console.log(`  Maps URL : ${buildMapsUrl(s.cid)}`);
  console.log(`  Polling  : Setiap ${s.intervalMinutes} menit`);
  console.log(`============================================================\n`);

  const liveCount = countReviews(s.cid, 'live');
  const expectedTotal = getProfile(s.cid)?.total_reviews ?? 50;
  const auth = getGoogleAuthStatus();
  // Jalankan sync saat startup jika belum ada data live, ATAU jika sesi login Google sudah ada namun data masih parsial (<80%)
  const shouldSyncOnStartup =
    liveCount === 0 || (auth.hasProfile && liveCount < Math.floor(expectedTotal * 0.8));
  startScheduler(shouldSyncOnStartup);
});
