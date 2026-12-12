import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, BellRing, CheckCircle2, RefreshCw, Star, X } from 'lucide-react';
import {
  clearDemoReviewsApi,
  clearGoogleLoginApi,
  fetchDashboard,
  getExportCsvUrl,
  importBulkReviewsApi,
  loadDemoSeedApi,
  openGoogleLoginApi,
  saveSettingsApi,
  triggerApifySyncApi,
  triggerManualSync,
  triggerSimulation,
  verifyApifyTokenApi,
  type DashboardQueryParams,
} from './api';
import { AspectsView } from './components/AspectsView';
import { KeywordsView } from './components/KeywordsView';
import { OverviewView } from './components/OverviewView';
import { PosterQrView } from './components/PosterQrView';
import { ReviewsView } from './components/ReviewsView';
import { SentimentView } from './components/SentimentView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import type {
  AspectKey,
  DashboardPayload,
  NavTab,
  RangeKey,
  Review,
  Sentiment,
  SyncState,
} from './types';

interface ToastItem {
  id: string;
  type: 'new-review' | 'success' | 'warning' | 'error';
  title: string;
  subtitle?: string;
  rating?: number;
  sentiment?: Sentiment;
}

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Filter global & halaman
  const [range, setRange] = useState<RangeKey>('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [activeKeyword, setActiveKeyword] = useState('');
  const [activeSentiment, setActiveSentiment] = useState<Sentiment | null>(null);
  const [activeAspect, setActiveAspect] = useState<AspectKey | null>(null);
  const [activeRating, setActiveRating] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<'terbaru' | 'terlama' | 'rating_tinggi' | 'rating_rendah'>('terbaru');

  // Data dashboard & status koneksi
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sseConnected, setSseConnected] = useState(false);
  const [liveSyncState, setLiveSyncState] = useState<SyncState | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);

  // Highlight ulasan baru & Toast
  const [highlightedIds, setHighlightedIds] = useState<Set<string>>(new Set());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [, setClockTick] = useState(0);

  // Debounce pencarian
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 260);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Tick 15 detik agar label "Terakhir sync: X menit lalu" selalu segar
  useEffect(() => {
    const t = setInterval(() => setClockTick((n) => n + 1), 15_000);
    return () => clearInterval(t);
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [{ ...toast, id }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 6000);
  }, []);

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const markHighlighted = useCallback((ids: string[]) => {
    if (!ids.length) return;
    setHighlightedIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      return next;
    });
    setTimeout(() => {
      setHighlightedIds((prev) => {
        const next = new Set(prev);
        ids.forEach((id) => next.delete(id));
        return next;
      });
    }, 9000);
  }, []);

  const queryParams: DashboardQueryParams = useMemo(
    () => ({
      range,
      search: debouncedSearch,
      keyword: activeKeyword,
      sentiment: activeSentiment,
      aspect: activeTab === 'ulasan' ? activeAspect : null,
      rating: activeTab === 'ulasan' ? activeRating : null,
      sort: activeTab === 'ulasan' ? sortBy : 'terbaru',
    }),
    [
      range,
      debouncedSearch,
      activeKeyword,
      activeSentiment,
      activeTab,
      activeAspect,
      activeRating,
      sortBy,
    ]
  );

  const queryRef = useRef(queryParams);
  queryRef.current = queryParams;

  const loadDashboard = useCallback(async (params: DashboardQueryParams, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const payload = await fetchDashboard(params);
      setData(payload);
      setLiveSyncState(payload.syncState);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(queryParams, Boolean(data));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryParams, loadDashboard]);

  // Koneksi Real-Time Server-Sent Events (/api/stream)
  useEffect(() => {
    const es = new EventSource('/api/stream');

    es.onopen = () => {
      setSseConnected(true);
    };

    es.onerror = () => {
      setSseConnected(false);
    };

    es.addEventListener('hello', (evt) => {
      setSseConnected(true);
      try {
        const parsed = JSON.parse((evt as MessageEvent).data);
        if (parsed.syncState) setLiveSyncState(parsed.syncState);
      } catch {
        /* abaikan */
      }
    });

    es.addEventListener('sync-start', () => {
      setLiveSyncState((prev) => (prev ? { ...prev, isScraping: true } : prev));
    });

    es.addEventListener('new-reviews', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data) as {
          source: string;
          count: number;
          reviews: Review[];
        };
        const incoming = parsed.reviews ?? [];
        if (incoming.length > 0) {
          markHighlighted(incoming.map((r) => r.review_id));
          const latest = incoming[0];
          pushToast({
            type: 'new-review',
            title:
              incoming.length > 1
                ? `Ulasan baru masuk! (+${incoming.length} ulasan)`
                : `Ulasan baru masuk! — ${latest.author_name}`,
            subtitle:
              latest.review_text ||
              `Memberikan rating ${latest.rating} bintang pada Gogs Coffee`,
            rating: latest.rating,
            sentiment: latest.sentiment,
          });

          // Sisipkan langsung di puncak daftar agar seketika terlihat sebelum re-fetch selesai
          setData((prev) => {
            if (!prev) return prev;
            const existingIds = new Set(prev.reviews.map((r) => r.review_id));
            const uniqueNew = incoming.filter((r) => !existingIds.has(r.review_id));
            if (!uniqueNew.length) return prev;
            return {
              ...prev,
              reviews: [...uniqueNew, ...prev.reviews],
            };
          });
        }
        loadDashboard(queryRef.current, true);
      } catch {
        /* abaikan */
      }
    });

    es.addEventListener('sync-complete', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data);
        if (parsed.syncState) setLiveSyncState(parsed.syncState);
      } catch {
        /* abaikan */
      }
      loadDashboard(queryRef.current, true);
    });

    es.addEventListener('settings-updated', (evt) => {
      try {
        const parsed = JSON.parse((evt as MessageEvent).data);
        if (parsed.syncState) setLiveSyncState(parsed.syncState);
      } catch {
        /* abaikan */
      }
      loadDashboard(queryRef.current, true);
    });

    es.addEventListener('auth-updated', () => {
      loadDashboard(queryRef.current, true);
    });

    return () => {
      es.close();
    };
  }, [loadDashboard, markHighlighted, pushToast]);

  // Handler Tombol "Sync Sekarang"
  const handleManualSync = async () => {
    setSyncBusy(true);
    try {
      const res = await triggerManualSync();
      setLiveSyncState(res.syncState);
      await loadDashboard(queryRef.current, true);
      if (res.alreadyRunning) {
        pushToast({
          type: 'warning',
          title: 'Sinkronisasi sedang berjalan',
          subtitle: 'Mohon tunggu proses scraping saat ini selesai.',
        });
      } else if (res.ok) {
        pushToast({
          type: 'success',
          title:
            res.newCount > 0
              ? `Sinkronisasi berhasil (+${res.newCount} ulasan baru)`
              : 'Sinkronisasi Google Maps selesai',
          subtitle: res.log.message,
        });
      } else {
        pushToast({
          type: 'warning',
          title: 'Scraping selesai dengan catatan',
          subtitle: res.log.message,
        });
      }
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Sinkronisasi gagal',
        subtitle: (err as Error).message,
      });
    } finally {
      setSyncBusy(false);
    }
  };

  // Handler Simulasi Ulasan Baru
  const handleQuickSimulate = async () => {
    try {
      await triggerSimulation();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal menjalankan simulasi',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleCustomSimulate = async (payload: {
    author_name: string;
    rating: number;
    review_text: string;
  }) => {
    try {
      await triggerSimulation(payload);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal menjalankan simulasi kustom',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleSaveSettings = async (payload: {
    cid: string;
    qrUrl: string;
    intervalMinutes: number;
    syncNow: boolean;
  }) => {
    try {
      const res = await saveSettingsApi(payload);
      await loadDashboard(queryRef.current, true);
      pushToast({
        type: res.warning ? 'warning' : 'success',
        title: 'Pengaturan berhasil disimpan & aktif',
        subtitle:
          res.warning ||
          `CID ${res.settings.cid} • Interval polling setiap ${res.settings.intervalMinutes} menit`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal menyimpan pengaturan',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleUpdateQrOnly = async (qrUrl: string) => {
    if (!data) return;
    await handleSaveSettings({
      cid: data.settings.cid,
      qrUrl,
      intervalMinutes: data.settings.intervalMinutes,
      syncNow: false,
    });
  };

  const handleLoadDemoSeed = async () => {
    const res = await loadDemoSeedApi();
    await loadDashboard(queryRef.current, true);
    pushToast({
      type: 'success',
      title: 'Dataset Demo berhasil dimuat',
      subtitle: `${res.inserted} ulasan demo ditambahkan (total ${res.total} ulasan di SQLite).`,
    });
  };

  const handleClearDemo = async () => {
    const res = await clearDemoReviewsApi();
    await loadDashboard(queryRef.current, true);
    pushToast({
      type: 'success',
      title: 'Data Simulasi & Demo dibersihkan',
      subtitle: `${res.removed} ulasan dihapus. Tersisa ${res.remainingLive} ulasan Live Scraper murni.`,
    });
  };

  const handleOpenGoogleLogin = async () => {
    try {
      const res = await openGoogleLoginApi();
      await loadDashboard(queryRef.current, true);
      pushToast({
        type: 'success',
        title: 'Jendela Browser Login Google Dibuka',
        subtitle: res.message,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal membuka browser login',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleClearGoogleLogin = async () => {
    try {
      const res = await clearGoogleLoginApi();
      await loadDashboard(queryRef.current, true);
      pushToast({
        type: 'success',
        title: 'Sesi Google Dihapus',
        subtitle: res.message,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal menghapus sesi Google',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleImportReviews = async (content: string) => {
    try {
      const res = await importBulkReviewsApi(content);
      await loadDashboard(queryRef.current, true);
      pushToast({
        type: 'success',
        title: `Berhasil Mengimpor +${res.inserted} Ulasan!`,
        subtitle: res.message,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Import Ulasan Gagal',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleSaveApifyToken = async (token: string) => {
    if (!data) return;
    try {
      const verify = await verifyApifyTokenApi(token);
      await saveSettingsApi({
        cid: data.settings.cid,
        qrUrl: data.settings.qrUrl,
        intervalMinutes: data.settings.intervalMinutes,
        apifyToken: token,
        syncNow: false,
      });
      await loadDashboard(queryRef.current, true);
      pushToast({
        type: 'success',
        title: 'Token Apify Tersimpan!',
        subtitle: `${verify.message} Mode Auto-Tarik default OFF (aman kredit). Nyalakan switch ON atau klik Tarik via Apify kapan saja.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Verifikasi Token Apify Gagal',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleToggleApifyAutoSync = async (enabled: boolean) => {
    if (!data) return;
    try {
      await saveSettingsApi({
        cid: data.settings.cid,
        qrUrl: data.settings.qrUrl,
        intervalMinutes: data.settings.intervalMinutes,
        apifyAutoSync: enabled,
        syncNow: false,
      });
      await loadDashboard(queryRef.current, true);
      pushToast({
        type: 'success',
        title: enabled ? 'Auto-Tarik Apify: ON' : 'Auto-Tarik Apify: OFF (Hanya Manual)',
        subtitle: enabled
          ? 'Apify akan otomatis menarik ulasan terbaru saat angka ulasan profil bertambah.'
          : 'Apify tidak akan berjalan otomatis di latar belakang (0 kredit terpakai kecuali Anda klik tombol manual).',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal mengubah status Auto-Tarik Apify',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleClearApifyToken = async () => {
    if (!data) return;
    try {
      await saveSettingsApi({
        cid: data.settings.cid,
        qrUrl: data.settings.qrUrl,
        intervalMinutes: data.settings.intervalMinutes,
        clearApifyToken: true,
        syncNow: false,
      });
      await loadDashboard(queryRef.current, true);
      pushToast({
        type: 'success',
        title: 'Token Apify Dihapus',
        subtitle: 'Sistem kembali ke mode lokal tanpa Apify.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Gagal menghapus token Apify',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleTriggerApifySync = async () => {
    try {
      pushToast({
        type: 'success',
        title: 'Menghubungi Actor Apify...',
        subtitle: 'Menarik ulasan urutan Terbaru (newest). Mohon tunggu sekitar 25–45 detik.',
      });
      const res = await triggerApifySyncApi(15);
      await loadDashboard(queryRef.current, true);
      if (res.alreadyRunning) {
        pushToast({
          type: 'warning',
          title: 'Sinkronisasi sedang berjalan',
          subtitle: 'Mohon tunggu proses saat ini selesai.',
        });
      } else if (res.ok) {
        pushToast({
          type: 'success',
          title:
            res.newCount > 0
              ? `Apify Selesai (+${res.newCount} Ulasan Baru!)`
              : 'Apify Selesai (Data Sudah Paling Baru)',
          subtitle: res.log.message,
        });
      }
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Sinkronisasi Apify Gagal',
        subtitle: (err as Error).message,
      });
    }
  };

  const handleResetReviewFilters = () => {
    setActiveSentiment(null);
    setActiveAspect(null);
    setActiveRating(null);
    setActiveKeyword('');
    setSearchInput('');
    setSortBy('terbaru');
  };

  const exportUrl = getExportCsvUrl(queryParams);

  return (
    <div className="flex min-h-screen bg-cream text-espresso">
      {/* Sidebar Kiri */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        totalReviewsBadge={data?.analytics.kpi.trackedAll ?? null}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Area Konten Kanan */}
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          activeTab={activeTab}
          search={searchInput}
          onSearchChange={setSearchInput}
          range={range}
          onRangeChange={setRange}
          sseConnected={sseConnected}
          syncState={liveSyncState ?? data?.syncState ?? null}
          syncBusy={syncBusy}
          onManualSync={handleManualSync}
          exportUrl={exportUrl}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        {/* Notifikasi Toast Melayang (Kanan Atas) */}
        <div className="no-print pointer-events-none fixed right-4 top-20 z-50 flex w-full max-w-sm flex-col gap-2.5">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`animate-toast-in pointer-events-auto rounded-2xl border p-3.5 shadow-lg ${
                t.type === 'new-review'
                  ? 'border-caramel bg-[#FFF9F2]'
                  : t.type === 'success'
                    ? 'border-sentiment-pos/35 bg-white'
                    : t.type === 'warning'
                      ? 'border-sentiment-neu/40 bg-white'
                      : 'border-sentiment-neg/35 bg-white'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  {t.type === 'new-review' ? (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-maroon text-white">
                      <BellRing className="h-3.5 w-3.5" />
                    </div>
                  ) : t.type === 'success' ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sentiment-pos" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-sentiment-neg" />
                  )}

                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-espresso">{t.title}</div>
                    {typeof t.rating === 'number' && (
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-0.5 text-caramel-gold">
                          {Array.from({ length: t.rating }).map((_, idx) => (
                            <Star key={idx} className="h-3 w-3 fill-current" />
                          ))}
                        </span>
                        {t.sentiment && (
                          <span
                            className={`rounded-full px-2 py-0.2 text-[10px] font-bold uppercase ${
                              t.sentiment === 'positif'
                                ? 'bg-sentiment-posBg text-sentiment-pos'
                                : t.sentiment === 'negatif'
                                  ? 'bg-sentiment-negBg text-sentiment-neg'
                                  : 'bg-sentiment-neuBg text-sentiment-neu'
                            }`}
                          >
                            {t.sentiment}
                          </span>
                        )}
                      </div>
                    )}
                    {t.subtitle && (
                      <p className="mt-1 line-clamp-2 text-[11.5px] leading-snug text-espresso-muted">
                        {t.subtitle}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="rounded p-0.5 text-espresso-muted hover:text-espresso"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Konten Utama */}
        <main className="flex-1 p-4 lg:p-7">
          {loading && !data ? (
            <div className="flex h-80 flex-col items-center justify-center gap-3 rounded-2xl border border-cream-border bg-white shadow-card">
              <RefreshCw className="h-7 w-7 animate-spin text-maroon" />
              <div className="text-sm font-bold text-espresso">
                Memuat Dashboard Review Gogs Coffee...
              </div>
              <div className="text-xs text-espresso-muted">
                Menghubungkan ke server Express, SQLite, dan stream real-time SSE
              </div>
            </div>
          ) : error && !data ? (
            <div className="rounded-2xl border border-sentiment-neg/30 bg-white p-8 text-center shadow-card">
              <AlertCircle className="mx-auto h-8 w-8 text-sentiment-neg" />
              <h2 className="mt-2 text-base font-extrabold text-espresso">
                Tidak dapat terhubung ke server Backend
              </h2>
              <p className="mt-1 text-xs text-espresso-muted">
                {error} — Pastikan perintah <code className="rounded bg-cream px-1.5 py-0.5">npm run dev</code> berjalan di root proyek.
              </p>
              <button
                type="button"
                onClick={() => loadDashboard(queryParams)}
                className="mt-4 rounded-xl bg-maroon px-4 py-2 text-xs font-bold text-white"
              >
                Coba Muat Ulang
              </button>
            </div>
          ) : data ? (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  analytics={data.analytics}
                  reviews={data.reviews}
                  settings={data.settings}
                  syncState={liveSyncState ?? data.syncState}
                  highlightedIds={highlightedIds}
                  activeKeyword={activeKeyword}
                  onSelectKeyword={setActiveKeyword}
                  activeSentiment={activeSentiment}
                  onSelectSentiment={setActiveSentiment}
                  onNavigateTab={setActiveTab}
                  onQuickSimulate={handleQuickSimulate}
                />
              )}

              {activeTab === 'ulasan' && (
                <ReviewsView
                  reviews={data.reviews}
                  totalInRange={data.analytics.kpi.trackedInRange}
                  settings={data.settings}
                  highlightedIds={highlightedIds}
                  activeSentiment={activeSentiment}
                  onSelectSentiment={setActiveSentiment}
                  activeAspect={activeAspect}
                  onSelectAspect={setActiveAspect}
                  activeRating={activeRating}
                  onSelectRating={setActiveRating}
                  activeKeyword={activeKeyword}
                  onSelectKeyword={setActiveKeyword}
                  sortBy={sortBy}
                  onSortChange={setSortBy}
                  onResetFilters={handleResetReviewFilters}
                  onQuickSimulate={handleQuickSimulate}
                />
              )}

              {activeTab === 'sentimen' && (
                <SentimentView
                  analytics={data.analytics}
                  reviews={data.reviews}
                  settings={data.settings}
                />
              )}

              {activeTab === 'kata_kunci' && (
                <KeywordsView
                  analytics={data.analytics}
                  reviews={data.reviews}
                  settings={data.settings}
                  activeKeyword={activeKeyword}
                  onSelectKeyword={setActiveKeyword}
                />
              )}

              {activeTab === 'aspek' && (
                <AspectsView
                  analytics={data.analytics}
                  onSelectAspectFilter={setActiveAspect}
                  onNavigateTab={setActiveTab}
                />
              )}

              {activeTab === 'poster_qr' && (
                <PosterQrView
                  settings={data.settings}
                  onUpdateQrUrl={handleUpdateQrOnly}
                />
              )}

              {activeTab === 'pengaturan' && (
                <SettingsView
                  settings={data.settings}
                  syncState={liveSyncState ?? data.syncState}
                  authStatus={data.authStatus ?? null}
                  logs={data.logs}
                  analytics={data.analytics}
                  onSaveSettings={handleSaveSettings}
                  onSaveApifyToken={handleSaveApifyToken}
                  onToggleApifyAutoSync={handleToggleApifyAutoSync}
                  onClearApifyToken={handleClearApifyToken}
                  onTriggerApifySync={handleTriggerApifySync}
                  onOpenGoogleLogin={handleOpenGoogleLogin}
                  onClearGoogleLogin={handleClearGoogleLogin}
                  onImportReviews={handleImportReviews}
                  onSimulateRandom={handleQuickSimulate}
                  onSimulateCustom={handleCustomSimulate}
                  onLoadDemoSeed={handleLoadDemoSeed}
                  onClearDemo={handleClearDemo}
                  onManualSync={handleManualSync}
                  syncBusy={syncBusy}
                />
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
};

export default App;
