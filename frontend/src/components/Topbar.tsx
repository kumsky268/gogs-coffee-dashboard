import React from 'react';
import {
  Calendar,
  Clock,
  Download,
  LogOut,
  MapPin,
  Menu,
  RefreshCw,
  Search,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { RANGE_OPTIONS, formatRelativeSync, getOperationalStatusWIB } from '../api';
import type { AccountUser, NavTab, RangeKey, SyncState } from '../types';

interface TopbarProps {
  activeTab: NavTab;
  search: string;
  onSearchChange: (val: string) => void;
  range: RangeKey;
  onRangeChange: (val: RangeKey) => void;
  sseConnected: boolean;
  syncState: SyncState | null;
  syncBusy: boolean;
  onManualSync: () => void;
  exportUrl: string;
  currentUser: AccountUser;
  onLogout: () => void;
  onOpenMobileMenu: () => void;
}

const TAB_TITLES: Record<NavTab, string> = {
  overview: 'Google Maps Review Analytics',
  ulasan: 'Daftar Ulasan Pelanggan',
  sentimen: 'Analisis Sentimen Lexicon',
  kata_kunci: 'Kata Kunci & Topik Populer',
  aspek: 'Analisis 5 Aspek Coffee Shop',
  poster_qr: 'Poster QR Review Kasir',
  pengaturan: 'Pengaturan Scraper & Mode Demo',
};

export const Topbar: React.FC<TopbarProps> = ({
  activeTab,
  search,
  onSearchChange,
  range,
  onRangeChange,
  sseConnected,
  syncState,
  syncBusy,
  onManualSync,
  exportUrl,
  currentUser,
  onLogout,
  onOpenMobileMenu,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const opStatus = getOperationalStatusWIB();
  const isSyncing = syncBusy || Boolean(syncState?.isScraping);
  const lastSyncTime = syncState?.lastLog?.finished_at;

  return (
    <header className="no-print sticky top-0 z-30 border-b border-cream-border bg-white/95 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 lg:px-7">
        {/* Kiri: tombol menu mobile + breadcrumb + pill lokasi & status jam buka */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            onClick={onOpenMobileMenu}
            className="rounded-xl border border-cream-border bg-cream p-2 text-espresso hover:bg-cream-muted lg:hidden"
            aria-label="Buka navigasi"
          >
            <Menu className="h-5 w-5" />
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-espresso-muted">
              <span>Dashboard</span>
              <span>/</span>
              <span className="truncate font-semibold text-espresso">{TAB_TITLES[activeTab]}</span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cream-border bg-cream px-2.5 py-0.5 text-[11.5px] font-semibold text-espresso">
                <MapPin className="h-3.5 w-3.5 text-maroon" />
                <span className="truncate">Gogs Coffee — Karang Tengah, Kota Tangerang</span>
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  opStatus.isOpen
                    ? 'bg-sentiment-posBg text-sentiment-pos'
                    : 'bg-cream-muted text-espresso-muted'
                }`}
                title="Jam Operasional: Selasa–Minggu, 17.00 – 02.00 WIB (Senin Tutup)"
              >
                <Clock className="h-3 w-3" />
                <span>{opStatus.label} • 17.00–02.00 WIB</span>
              </span>
            </div>
          </div>
        </div>

        {/* Kanan: Pencarian, Filter Waktu, Badge Real-Time SSE, Sync Sekarang, Unduh CSV */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Kolom Pencarian */}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-espresso-muted" />
            <input
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari ulasan atau kata kunci..."
              className="w-48 rounded-xl border border-cream-border bg-cream/70 py-1.5 pl-8 pr-7 text-xs font-medium text-espresso placeholder:text-espresso-muted/70 focus:border-caramel focus:bg-white focus:outline-none sm:w-56"
            />
            {search && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-espresso-muted hover:text-espresso"
                title="Bersihkan pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filter Rentang Waktu */}
          <div className="relative flex items-center">
            <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-espresso-muted" />
            <select
              value={range}
              onChange={(e) => onRangeChange(e.target.value as RangeKey)}
              aria-label="Filter rentang waktu"
              className="rounded-xl border border-cream-border bg-white py-1.5 pl-8 pr-7 text-xs font-semibold text-espresso focus:border-caramel focus:outline-none"
            >
              {RANGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Badge Koneksi Real-Time SSE */}
          <div
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11.5px] font-semibold ${
              sseConnected
                ? 'border-sentiment-pos/25 bg-sentiment-posBg text-sentiment-pos'
                : 'border-sentiment-neu/30 bg-sentiment-neuBg text-sentiment-neu'
            }`}
            title={
              sseConnected
                ? 'Terhubung ke Server-Sent Events (/api/stream) — otomatis update tanpa refresh'
                : 'Menghubungkan ulang ke stream real-time...'
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${
                sseConnected ? 'animate-pulse bg-sentiment-pos' : 'bg-sentiment-neu'
              }`}
            />
            <span>
              {sseConnected ? 'Live' : 'Reconnecting'} • Terakhir sync: {formatRelativeSync(lastSyncTime)}
            </span>
          </div>

          {/* Tombol Sync Sekarang (Khusus Admin) */}
          {isAdmin && (
            <button
              onClick={onManualSync}
              disabled={isSyncing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-maroon px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-maroon-dark disabled:cursor-not-allowed disabled:opacity-70"
              title="Jalankan scraping Google Maps sekarang"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Menyinkronkan...' : 'Sync Sekarang'}</span>
            </button>
          )}

          {/* Tombol Unduh Laporan CSV */}
          <a
            href={exportUrl}
            className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-white px-3 py-1.5 text-xs font-semibold text-espresso shadow-sm transition hover:border-caramel hover:bg-cream"
            title="Unduh laporan ulasan terfilter dalam format CSV"
          >
            <Download className="h-3.5 w-3.5 text-caramel" />
            <span className="hidden sm:inline">Unduh Laporan (CSV)</span>
            <span className="sm:hidden">CSV</span>
          </a>

          {/* Badge Role & Tombol Logout */}
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-cream-border bg-cream px-2.5 py-1 text-xs font-bold text-espresso">
            {isAdmin ? (
              <ShieldCheck className="h-3.5 w-3.5 text-maroon" />
            ) : (
              <User className="h-3.5 w-3.5 text-caramel" />
            )}
            <span className="max-w-[110px] truncate">{currentUser.username}</span>
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] uppercase ${
                isAdmin ? 'bg-maroon text-white' : 'bg-caramel-light text-espresso'
              }`}
            >
              {currentUser.role}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="ml-0.5 rounded p-0.5 text-espresso-muted hover:text-maroon"
              title="Keluar (Logout)"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
