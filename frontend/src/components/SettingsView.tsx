import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Copy,
  Database,
  ExternalLink,
  KeyRound,
  LogOut,
  Play,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AccountUser,
  Analytics,
  GoogleAuthStatus,
  ScrapeLog,
  SettingsPayload,
  SyncState,
  UserRole,
} from '../types';

interface SettingsViewProps {
  settings: SettingsPayload;
  syncState: SyncState | null;
  authStatus: GoogleAuthStatus | null;
  logs: ScrapeLog[];
  analytics: Analytics;
  currentUser: AccountUser;
  users: AccountUser[];
  onCreateUser: (payload: {
    username: string;
    displayName: string;
    password: string;
    role: UserRole;
  }) => Promise<void>;
  onDeleteUser: (id: number) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  onSaveSettings: (payload: {
    cid: string;
    qrUrl: string;
    intervalMinutes: number;
    apifyToken?: string;
    clearApifyToken?: boolean;
    syncNow: boolean;
  }) => Promise<void>;
  onSaveApifyToken: (token: string) => Promise<void>;
  onToggleApifyAutoSync: (enabled: boolean) => Promise<void>;
  onClearApifyToken: () => Promise<void>;
  onTriggerApifySync: () => Promise<void>;
  onOpenGoogleLogin: () => Promise<void>;
  onClearGoogleLogin: () => Promise<void>;
  onImportReviews: (content: string) => Promise<void>;
  onSimulateRandom: () => Promise<void>;
  onSimulateCustom: (payload: {
    author_name: string;
    rating: number;
    review_text: string;
  }) => Promise<void>;
  onLoadDemoSeed: () => Promise<void>;
  onClearDemo: () => Promise<void>;
  onManualSync: () => Promise<void>;
  syncBusy: boolean;
}

const STATUS_BADGE: Record<ScrapeLog['status'], string> = {
  sukses: 'bg-sentiment-posBg text-sentiment-pos border-sentiment-pos/25',
  simulasi: 'bg-maroon-soft text-maroon border-maroon/25',
  seed: 'bg-caramel-light text-espresso border-caramel/35',
  captcha: 'bg-sentiment-neuBg text-sentiment-neu border-sentiment-neu/35',
  gagal: 'bg-sentiment-negBg text-sentiment-neg border-sentiment-neg/25',
};

/**
 * Snippet baca-DOM 1-klik (opsional) untuk dijalankan di Console browser pengguna sendiri
 * jika pengguna ingin menyalin seluruh 155 ulasan beserta bintang & foto ke JSON secara instan.
 */
const CONSOLE_EXTRACTOR_SNIPPET = `(async () => {
  document.querySelectorAll('button.w8nwRe').forEach(b => b.click());
  await new Promise(r => setTimeout(r, 600));
  const cards = [...document.querySelectorAll('div[data-review-id]')].filter(el => !el.parentElement?.closest('div[data-review-id="' + el.getAttribute('data-review-id') + '"]'));
  const data = cards.map(n => ({
    review_id: 'gm_' + n.getAttribute('data-review-id'),
    author_name: (n.querySelector('.d4r55')?.textContent || n.getAttribute('aria-label') || 'Pengguna Google').trim(),
    author_badge: (n.querySelector('.RfnDt')?.textContent || '').trim() || null,
    author_photo: n.querySelector('img.NBa7we')?.src || null,
    rating: Number((n.querySelector('span.kvMYJc[role="img"]')?.getAttribute('aria-label') || '5').match(/\\d/)?.[0] || 5),
    relative_time: (n.querySelector('span.rsqaWe')?.textContent || 'Baru saja').trim(),
    review_text: (n.querySelector('.MyEned span.wiI7pd, span.wiI7pd')?.textContent || '').replace(/\\s+/g, ' ').trim()
  }));
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ulasan-gogs-coffee.json';
  a.click();
  console.log('Selesai! File ulasan-gogs-coffee.json (' + data.length + ' ulasan) berhasil diunduh. Pilih file tersebut di Dashboard Gogs Coffee.');
})();`;

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  syncState,
  authStatus,
  logs,
  analytics,
  currentUser,
  users,
  onCreateUser,
  onDeleteUser,
  onChangePassword,
  onSaveSettings,
  onSaveApifyToken,
  onToggleApifyAutoSync,
  onClearApifyToken,
  onTriggerApifySync,
  onOpenGoogleLogin,
  onClearGoogleLogin,
  onImportReviews,
  onSimulateRandom,
  onSimulateCustom,
  onLoadDemoSeed,
  onClearDemo,
  onManualSync,
  syncBusy,
}) => {
  const [cid, setCid] = useState(settings.cid);
  const [qrUrl, setQrUrl] = useState(settings.qrUrl);
  const [intervalMinutes, setIntervalMinutes] = useState(settings.intervalMinutes);
  const [syncOnSave, setSyncOnSave] = useState(false);
  const [saving, setSaving] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Smart Hybrid Apify
  const [apifyTokenInput, setApifyTokenInput] = useState('');
  const [apifyBusy, setApifyBusy] = useState(false);

  // Import Massal
  const [importText, setImportText] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [copiedSnippet, setCopiedSnippet] = useState(false);

  // Simulasi Real-Time
  const [showCustomSim, setShowCustomSim] = useState(false);
  const [simAuthor, setSimAuthor] = useState('Mahasiswa Penguji');
  const [simRating, setSimRating] = useState(5);
  const [simText, setSimText] = useState(
    'Kopi susu gula arennya enak banget, WiFi kenceng dan colokan banyak buat nugas malam, cuma parkir motor agak sempit.'
  );
  const [simBusy, setSimBusy] = useState(false);

  // Manajemen Akun Pengguna & Ubah Password
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('user');
  const [userBusy, setUserBusy] = useState(false);
  const [curPass, setCurPass] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [passBusy, setPassBusy] = useState(false);

  useEffect(() => {
    setCid(settings.cid);
    setQrUrl(settings.qrUrl);
    setIntervalMinutes(settings.intervalMinutes);
  }, [settings.cid, settings.qrUrl, settings.intervalMinutes]);

  const handleSubmitSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveSettings({
        cid: cid.trim(),
        qrUrl: qrUrl.trim(),
        intervalMinutes: Number(intervalMinutes) || 3,
        syncNow: syncOnSave,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleOpenLogin = async () => {
    setAuthBusy(true);
    try {
      await onOpenGoogleLogin();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    setAuthBusy(true);
    try {
      await onClearGoogleLogin();
    } finally {
      setAuthBusy(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportText(reader.result);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;
    setImportBusy(true);
    try {
      await onImportReviews(importText);
      setImportText('');
    } finally {
      setImportBusy(false);
    }
  };

  const handleCopySnippet = async () => {
    await navigator.clipboard.writeText(CONSOLE_EXTRACTOR_SNIPPET);
    setCopiedSnippet(true);
    setTimeout(() => setCopiedSnippet(false), 2500);
  };

  const handleRunRandomSim = async () => {
    setSimBusy(true);
    try {
      await onSimulateRandom();
    } finally {
      setSimBusy(false);
    }
  };

  const handleRunCustomSim = async (e: React.FormEvent) => {
    e.preventDefault();
    setSimBusy(true);
    try {
      await onSimulateCustom({
        author_name: simAuthor,
        rating: simRating,
        review_text: simText,
      });
    } finally {
      setSimBusy(false);
    }
  };

  const handleSaveApifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apifyTokenInput.trim()) return;
    setApifyBusy(true);
    try {
      await onSaveApifyToken(apifyTokenInput.trim());
      setApifyTokenInput('');
    } finally {
      setApifyBusy(false);
    }
  };

  const handleRemoveApify = async () => {
    setApifyBusy(true);
    try {
      await onClearApifyToken();
    } finally {
      setApifyBusy(false);
    }
  };

  const handleDirectApifySync = async () => {
    setApifyBusy(true);
    try {
      await onTriggerApifySync();
    } finally {
      setApifyBusy(false);
    }
  };

  const handleToggleAuto = async () => {
    setApifyBusy(true);
    try {
      await onToggleApifyAutoSync(!settings.apifyAutoSync);
    } finally {
      setApifyBusy(false);
    }
  };

  const totalProfile = analytics.kpi.totalReviewsProfile ?? 155;
  const deltaPending = Math.max(0, totalProfile - analytics.sourceCounts.live);

  return (
    <div className="space-y-6">
      {/* ==================== PANEL UTAMA: SMART HYBRID APIFY (AUTO-SYNC ULASAN TERBARU) ==================== */}
      <form
        onSubmit={handleSaveApifySubmit}
        className="rounded-2xl border border-caramel/50 bg-white p-6 shadow-card"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-maroon text-white">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-espresso">
                Smart Hybrid Apify — Otomatis Tarik Teks Review Baru (Sort: Newest)
              </h1>
              <p className="text-xs text-espresso-muted">
                Playwright lokal (Rp 0) memantau perubahan jumlah ulasan tiap {settings.intervalMinutes} menit. <strong>Apify hanya dipanggil otomatis saat terdeteksi review baru masuk</strong> (hemat kredit gratis \$5/bulan).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {settings.apifyConfigured ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sentiment-pos/30 bg-sentiment-posBg px-3 py-1 text-xs font-bold text-sentiment-pos">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Token Tersimpan ({settings.apifyTokenMasked})</span>
                </span>

                {/* Tombol Switch ON / OFF Auto-Sync Apify */}
                <button
                  type="button"
                  onClick={handleToggleAuto}
                  disabled={apifyBusy}
                  role="switch"
                  aria-checked={Boolean(settings.apifyAutoSync)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-extrabold transition ${
                    settings.apifyAutoSync
                      ? 'border-sentiment-pos bg-sentiment-pos text-white shadow-sm'
                      : 'border-cream-border bg-cream text-espresso hover:border-caramel'
                  }`}
                  title={
                    settings.apifyAutoSync
                      ? 'Auto-Sync ON: Apify otomatis dipanggil saat total ulasan di profil naik'
                      : 'Auto-Sync OFF: Apify tidak pernah jalan otomatis di latar belakang (hanya jalan saat tombol Tarik via Apify diklik)'
                  }
                >
                  <span
                    className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                      settings.apifyAutoSync ? 'bg-white/30' : 'bg-espresso/20'
                    }`}
                  >
                    <span
                      className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                        settings.apifyAutoSync ? 'translate-x-3.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                  <span>
                    Auto-Tarik Apify: {settings.apifyAutoSync ? 'ON' : 'OFF (Manual Saja)'}
                  </span>
                </button>
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sentiment-neu/35 bg-sentiment-neuBg px-3 py-1 text-xs font-bold text-sentiment-neu">
                <span>Token Apify Belum Diisi</span>
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="md:col-span-7">
            <input
              type="password"
              value={apifyTokenInput}
              onChange={(e) => setApifyTokenInput(e.target.value)}
              placeholder={
                settings.apifyConfigured
                  ? `Token tersimpan (${settings.apifyTokenMasked}) — tempel token baru jika ingin mengganti`
                  : 'Tempel Personal API Token Apify (apify_api_xxxxxxxxxxxxxxxxxxxx)...'
              }
              className="w-full rounded-xl border border-cream-border bg-cream/60 px-3.5 py-2.5 text-xs font-semibold text-espresso focus:border-caramel focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 md:col-span-5">
            <button
              type="submit"
              disabled={apifyBusy || !apifyTokenInput.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-maroon px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-maroon-dark disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{apifyBusy ? 'Memverifikasi...' : 'Simpan & Uji Token'}</span>
            </button>

            {settings.apifyConfigured && (
              <>
                <button
                  type="button"
                  onClick={handleDirectApifySync}
                  disabled={apifyBusy || syncBusy || Boolean(syncState?.isScraping)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-caramel bg-cream px-3.5 py-2.5 text-xs font-bold text-espresso transition hover:bg-cream-muted disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 text-maroon ${
                      apifyBusy || syncBusy || syncState?.isScraping ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {deltaPending > 0
                      ? `Tarik +${deltaPending} Review Baru via Apify`
                      : 'Cek Terbaru via Apify'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleRemoveApify}
                  disabled={apifyBusy}
                  className="inline-flex items-center gap-1 rounded-xl border border-sentiment-neg/25 bg-sentiment-negBg px-3 py-2.5 text-xs font-bold text-sentiment-neg hover:opacity-90"
                  title="Hapus token Apify dan kembali ke mode lokal murni"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
      </form>

      {/* ==================== BARIS KEDUA: IMPORT MASSAL SELURUH ULASAN ASLI (OPSIONAL / CADANGAN) ==================== */}
      <div className="grid grid-cols-1 gap-6">
        <form
          onSubmit={handleImportSubmit}
          className="rounded-2xl border border-caramel/45 bg-white p-6 shadow-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-maroon text-white">
                <ClipboardPaste className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-extrabold text-espresso">
                  Import Seluruh {totalProfile} Ulasan Asli Gogs Coffee (Copy-Paste / JSON / CSV)
                </h1>
                <p className="text-xs text-espresso-muted">
                  Google Maps memberlakukan <em>Tampilan Terbatas</em> (maksimal 5 ulasan) pada semua browser otomatis/bot termasuk jika login. Untuk memasukkan seluruh <strong>{totalProfile} ulasan asli</strong> sekaligus, salin dari browser biasa Anda:
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-sentiment-pos/30 bg-sentiment-posBg px-3 py-1 text-xs font-bold text-sentiment-pos">
                Tersimpan di SQLite: {analytics.sourceCounts.live} / {totalProfile} ulasan
              </span>
              <a
                href={settings.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-xl bg-maroon px-3 py-1.5 text-xs font-bold text-white hover:bg-maroon-dark"
              >
                <span>1. Buka Gogs Coffee di Browser Anda</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cream-border bg-cream/70 px-3.5 py-2.5 text-xs text-espresso-muted">
            <span>
              <strong className="text-espresso">Langkah 30 Detik:</strong> (1) Buka link di atas pada Chrome biasa Anda → klik tab <strong>Ulasan</strong> → scroll sampai semua {totalProfile} ulasan termuat. (2) Blok &amp; <kbd className="rounded bg-white px-1.5 py-0.5 font-bold">Ctrl+C</kbd> teks ulasan <em>ATAU</em> tekan <kbd className="rounded bg-white px-1.5 py-0.5 font-bold">F12</kbd> (Console) dan jalankan skrip pembantu di kanan ini. (3) <kbd className="rounded bg-white px-1.5 py-0.5 font-bold">Ctrl+V</kbd> di kotak bawah:
            </span>
            <button
              type="button"
              onClick={handleCopySnippet}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-espresso px-3 py-1.5 text-[11.5px] font-bold text-white hover:bg-espresso-light"
            >
              {copiedSnippet ? (
                <>
                  <Check className="h-3.5 w-3.5 text-caramel-gold" />
                  <span>Skrip Tersalin!</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-caramel-gold" />
                  <span>Salin Skrip Pembaca DOM</span>
                </>
              )}
            </button>
          </div>

          <textarea
            rows={5}
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Tempel (Ctrl+V) hasil Copy-Paste teks ulasan dari Google Maps, JSON array (termasuk Google Takeout reviews.json), atau CSV di sini..."
            className="mt-3 w-full rounded-xl border border-cream-border bg-cream/50 p-3 text-xs font-medium text-espresso placeholder:text-espresso-muted/70 focus:border-caramel focus:bg-white focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-cream-border bg-cream px-3 py-2 text-xs font-bold text-espresso hover:border-caramel">
                <Upload className="h-3.5 w-3.5 text-caramel" />
                <span>Pilih File .JSON / .CSV</span>
                <input
                  type="file"
                  accept=".json,.csv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={onManualSync}
                disabled={syncBusy || Boolean(syncState?.isScraping)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-white px-3 py-2 text-xs font-bold text-espresso hover:border-caramel disabled:opacity-60"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${syncBusy || syncState?.isScraping ? 'animate-spin' : ''}`}
                />
                <span>{syncBusy || syncState?.isScraping ? 'Menyinkronkan...' : 'Sync Profil & Ulasan Publik'}</span>
              </button>
            </div>

            <button
              type="submit"
              disabled={importBusy || !importText.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-maroon px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-maroon-dark disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-caramel-gold" />
              <span>{importBusy ? 'Menganalisis & Menyimpan...' : 'Import & Analisis Semua ke SQLite'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* ==================== BARIS BAWAH: KONFIGURASI .ENV + MODE DEMO + LOG SCRAPING ==================== */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Kolom Kiri (6/12): Konfigurasi Scraper & .env Live */}
        <div className="space-y-6 xl:col-span-6">
          <form
            onSubmit={handleSubmitSettings}
            className="rounded-2xl border border-cream-border bg-white p-6 shadow-card"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cream text-maroon">
                <Settings className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-espresso">
                  Konfigurasi Scraper &amp; Variabel Lingkungan (.env)
                </h2>
                <p className="text-xs text-espresso-muted">
                  Perubahan langsung disimpan ke <code className="rounded bg-cream px-1">backend/.env</code> dan aktif tanpa restart server
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-bold text-espresso">
                  Target CID Google Maps (<code className="text-maroon">GOOGLE_MAPS_CID</code>)
                </label>
                <input
                  type="text"
                  value={cid}
                  onChange={(e) => setCid(e.target.value)}
                  placeholder="14791321943305136198"
                  required
                  className="mt-1.5 w-full rounded-xl border border-cream-border bg-cream/60 px-3.5 py-2 text-xs font-semibold text-espresso focus:border-caramel focus:bg-white focus:outline-none"
                />
                <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-espresso-muted">
                  <span>URL Otomatis:</span>
                  <a
                    href={`https://www.google.com/maps?cid=${encodeURIComponent(cid.trim() || settings.cid)}&hl=id&gl=ID`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-maroon hover:underline"
                  >
                    <span>https://www.google.com/maps?cid={cid.trim() || settings.cid}&amp;hl=id&amp;gl=ID</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-espresso">
                  Link Direct Review Poster QR (<code className="text-maroon">GOOGLE_REVIEW_QR_URL</code>)
                </label>
                <input
                  type="url"
                  value={qrUrl}
                  onChange={(e) => setQrUrl(e.target.value)}
                  placeholder="Opsional (kosongkan untuk otomatis memakai URL profil dari CID)"
                  className="mt-1.5 w-full rounded-xl border border-cream-border bg-cream/60 px-3.5 py-2 text-xs font-medium text-espresso focus:border-caramel focus:bg-white focus:outline-none"
                />
                <p className="mt-1 text-[11px] text-espresso-muted">
                  Target QR aktif saat ini: <strong className="text-espresso">{settings.qrTargetUrl}</strong>
                </p>
              </div>

              <div>
                <label className="block text-xs font-bold text-espresso">
                  Interval Polling Otomatis (<code className="text-maroon">SCRAPE_INTERVAL_MINUTES</code>)
                </label>
                <div className="mt-1.5 flex items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={intervalMinutes}
                    onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                    className="w-28 rounded-xl border border-cream-border bg-cream/60 px-3.5 py-2 text-xs font-bold text-espresso focus:border-caramel focus:bg-white focus:outline-none"
                  />
                  <span className="text-xs font-medium text-espresso-muted">
                    menit (Rekomendasi: 3–5 menit agar aman dari pembatasan/CAPTCHA Google)
                  </span>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-espresso">
                <input
                  type="checkbox"
                  checked={syncOnSave}
                  onChange={(e) => setSyncOnSave(e.target.checked)}
                  className="h-4 w-4 rounded border-cream-border text-maroon focus:ring-caramel"
                />
                <span>Jalankan scraping ulang segera setelah pengaturan disimpan</span>
              </label>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-cream-border pt-4">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-maroon px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-maroon-dark disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan & Aktifkan Pengaturan'}</span>
              </button>
            </div>
          </form>
        </div>

        {/* Kolom Kanan (6/12): Mode Demo Presentasi Kuliah + Log 5 Aktivitas Terakhir */}
        <div className="space-y-6 xl:col-span-6">
          <div className="rounded-2xl border border-cream-border bg-white p-6 shadow-card">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-maroon-soft text-maroon">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-espresso">
                  Pengaman Demo Presentasi Kuliah (SSE Real-Time)
                </h2>
                <p className="text-xs text-espresso-muted">
                  Uji aliran ulasan masuk secara real-time lewat SQLite → NLP Lokal → SSE (<code className="rounded bg-cream px-1">/api/stream</code>)
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRunRandomSim}
                disabled={simBusy}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-maroon to-[#942923] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:opacity-95 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Simulasi Ulasan Baru (Demo Real-Time)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCustomSim((v) => !v)}
                className="rounded-xl border border-cream-border bg-cream px-3.5 py-2.5 text-xs font-bold text-espresso transition hover:border-caramel"
              >
                {showCustomSim ? 'Tutup Form Kustom' : 'Tulis Ulasan Uji Coba Sendiri'}
              </button>
            </div>

            {showCustomSim && (
              <form
                onSubmit={handleRunCustomSim}
                className="mt-4 space-y-3 rounded-xl border border-cream-border bg-cream/60 p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-espresso">Nama Pengulas</label>
                    <input
                      type="text"
                      value={simAuthor}
                      onChange={(e) => setSimAuthor(e.target.value)}
                      required
                      className="mt-1 w-full rounded-lg border border-cream-border bg-white px-3 py-1.5 text-xs font-medium text-espresso focus:border-caramel focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-espresso">Rating Bintang</label>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setSimRating(star)}
                          className={`inline-flex items-center gap-0.5 rounded-lg border px-2 py-1 text-xs font-bold ${
                            simRating === star
                              ? 'border-caramel bg-caramel text-white'
                              : 'border-cream-border bg-white text-espresso'
                          }`}
                        >
                          <span>{star}</span>
                          <Star className="h-3 w-3 fill-current" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-espresso">
                    Teks Ulasan (dianalisis modul NLP Lexicon &amp; 5 Aspek otomatis)
                  </label>
                  <textarea
                    rows={3}
                    value={simText}
                    onChange={(e) => setSimText(e.target.value)}
                    required
                    className="mt-1 w-full rounded-lg border border-cream-border bg-white p-2.5 text-xs text-espresso focus:border-caramel focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={simBusy}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-espresso px-3.5 py-2 text-xs font-bold text-white hover:bg-espresso-light disabled:opacity-60"
                >
                  <Sparkles className="h-3.5 w-3.5 text-caramel-gold" />
                  <span>Kirim &amp; Pancarkan via SSE</span>
                </button>
              </form>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-cream-border pt-4 text-xs">
              <div className="text-espresso-muted">
                Isi DB saat ini:{' '}
                <strong className="text-espresso">{analytics.sourceCounts.live} Live</strong> ·{' '}
                <strong className="text-maroon">{analytics.sourceCounts.simulasi} Simulasi</strong> ·{' '}
                <strong className="text-caramel">{analytics.sourceCounts.seed} Demo Seed</strong>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onLoadDemoSeed}
                  className="inline-flex items-center gap-1 rounded-lg border border-cream-border bg-white px-2.5 py-1.5 text-[11px] font-bold text-espresso hover:border-caramel"
                >
                  <Database className="h-3 w-3 text-caramel" />
                  <span>Muat Dataset Demo (38)</span>
                </button>

                {(analytics.sourceCounts.simulasi > 0 || analytics.sourceCounts.seed > 0) && (
                  <button
                    type="button"
                    onClick={onClearDemo}
                    className="inline-flex items-center gap-1 rounded-lg border border-sentiment-neg/25 bg-sentiment-negBg px-2.5 py-1.5 text-[11px] font-bold text-sentiment-neg hover:opacity-90"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Reset ke Live Murni</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Log 5 Aktivitas Scraping Terakhir */}
          <div className="rounded-2xl border border-cream-border bg-white p-6 shadow-card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-maroon" />
                <h2 className="text-sm font-extrabold text-espresso">
                  Log 5 Aktivitas Scraping &amp; Sinkronisasi Terakhir
                </h2>
              </div>
              {syncState?.nextRunAt && (
                <span className="text-[11px] font-semibold text-espresso-muted">
                  Jadwal berikutnya:{' '}
                  {new Date(syncState.nextRunAt).toLocaleTimeString('id-ID', {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              )}
            </div>

            <div className="mt-4 space-y-2.5">
              {logs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-cream-border bg-cream/50 p-4 text-center text-xs text-espresso-muted">
                  Belum ada riwayat aktivitas scraping.
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className="flex flex-col justify-between gap-2 rounded-xl border border-cream-border bg-cream/45 p-3 text-xs sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold uppercase ${
                            STATUS_BADGE[log.status]
                          }`}
                        >
                          {log.status === 'sukses' && <CheckCircle2 className="h-3 w-3" />}
                          {log.status}
                        </span>
                        <span className="font-bold text-espresso">Trigger: {log.trigger}</span>
                        <span className="text-[11px] text-espresso-muted">
                          • {(log.duration_ms / 1000).toFixed(1)} dtk • Ditemukan {log.found}, Baru +{log.inserted}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-espresso-muted">{log.message}</p>
                    </div>

                    <span className="shrink-0 text-[11px] font-semibold text-espresso-muted">
                      {new Date(log.finished_at).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Manajemen Akun Pengguna (Admin & User) + Ubah Password */}
          <div className="rounded-2xl border border-cream-border bg-white p-6 shadow-card">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-maroon-soft text-maroon">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-espresso">
                  Manajemen Akun Login (Role Admin &amp; User)
                </h2>
                <p className="text-[11.5px] text-espresso-muted">
                  Kelola hak akses pengguna dashboard serta ubah password akun Anda ({currentUser.username})
                </p>
              </div>
            </div>

            {/* Daftar Akun */}
            <div className="mt-4 space-y-2">
              {users.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-cream-border bg-cream/40 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-bold text-espresso">
                      <span className="truncate">{u.display_name}</span>
                      <span className="text-espresso-muted">(@{u.username})</span>
                      {u.id === currentUser.id && (
                        <span className="rounded bg-sentiment-posBg px-1.5 py-0.5 text-[10px] font-bold text-sentiment-pos">
                          Anda
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${
                        u.role === 'admin'
                          ? 'bg-maroon text-white'
                          : 'border border-cream-border bg-white text-espresso'
                      }`}
                    >
                      {u.role === 'admin' && <ShieldCheck className="h-3 w-3" />}
                      <span>{u.role}</span>
                    </span>
                    {u.id !== currentUser.id && (
                      <button
                        type="button"
                        onClick={() => onDeleteUser(u.id)}
                        className="rounded-lg p-1 text-espresso-muted hover:bg-sentiment-negBg hover:text-sentiment-neg"
                        title={`Hapus akun ${u.username}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Form Tambah Akun Baru */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setUserBusy(true);
                try {
                  await onCreateUser({
                    username: newUsername,
                    displayName: newDisplayName || newUsername,
                    password: newUserPass,
                    role: newUserRole,
                  });
                  setNewUsername('');
                  setNewDisplayName('');
                  setNewUserPass('');
                  setNewUserRole('user');
                } finally {
                  setUserBusy(false);
                }
              }}
              className="mt-4 border-t border-cream-border pt-4"
            >
              <div className="text-xs font-bold text-espresso">Tambah Akun Baru</div>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="Username (tanpa spasi)"
                  className="rounded-xl border border-cream-border bg-cream/50 px-3 py-2 text-xs font-medium text-espresso focus:border-caramel focus:bg-white focus:outline-none"
                />
                <input
                  type="text"
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="Nama Tampilan"
                  className="rounded-xl border border-cream-border bg-cream/50 px-3 py-2 text-xs font-medium text-espresso focus:border-caramel focus:bg-white focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newUserPass}
                  onChange={(e) => setNewUserPass(e.target.value)}
                  placeholder="Password (min. 6 karakter)"
                  className="rounded-xl border border-cream-border bg-cream/50 px-3 py-2 text-xs font-medium text-espresso focus:border-caramel focus:bg-white focus:outline-none"
                />
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                  aria-label="Pilih role akun baru"
                  className="rounded-xl border border-cream-border bg-white px-3 py-2 text-xs font-bold text-espresso focus:border-caramel focus:outline-none"
                >
                  <option value="user">Role: User (Viewer Analitik)</option>
                  <option value="admin">Role: Admin (Akses Penuh)</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={userBusy}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-espresso px-3.5 py-2 text-xs font-bold text-white hover:bg-espresso-light disabled:opacity-60"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>{userBusy ? 'Menambahkan...' : 'Tambah Akun'}</span>
              </button>
            </form>

            {/* Form Ubah Password Sendiri */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setPassBusy(true);
                try {
                  await onChangePassword(curPass, nextPass);
                  setCurPass('');
                  setNextPass('');
                } finally {
                  setPassBusy(false);
                }
              }}
              className="mt-4 border-t border-cream-border pt-4"
            >
              <div className="text-xs font-bold text-espresso">
                Ubah Password Akun Anda (@{currentUser.username})
              </div>
              <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <input
                  type="password"
                  required
                  value={curPass}
                  onChange={(e) => setCurPass(e.target.value)}
                  placeholder="Password saat ini"
                  className="rounded-xl border border-cream-border bg-cream/50 px-3 py-2 text-xs font-medium text-espresso focus:border-caramel focus:bg-white focus:outline-none"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={nextPass}
                  onChange={(e) => setNextPass(e.target.value)}
                  placeholder="Password baru (min. 6 karakter)"
                  className="rounded-xl border border-cream-border bg-cream/50 px-3 py-2 text-xs font-medium text-espresso focus:border-caramel focus:bg-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={passBusy}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-maroon px-3.5 py-2 text-xs font-bold text-white hover:bg-maroon-dark disabled:opacity-60"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>{passBusy ? 'Menyimpan...' : 'Simpan Password Baru'}</span>
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
