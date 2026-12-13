import React from 'react';
import {
  BarChart3,
  Coffee,
  Hash,
  LayoutDashboard,
  LogOut,
  MessageSquareQuote,
  PieChart,
  QrCode,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import type { AccountUser, NavTab } from '../types';

interface SidebarProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  totalReviewsBadge?: number | null;
  currentUser: AccountUser;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const MENU_ITEMS: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'ulasan', label: 'Ulasan Google Maps', icon: MessageSquareQuote },
  { id: 'sentimen', label: 'Analisis Sentimen', icon: PieChart },
  { id: 'kata_kunci', label: 'Kata Kunci & Topik', icon: Hash },
  { id: 'aspek', label: 'Analisis Aspek', icon: BarChart3 },
  { id: 'poster_qr', label: 'Poster QR Review', icon: QrCode },
  { id: 'pengaturan', label: 'Pengaturan', icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  totalReviewsBadge,
  currentUser,
  onLogout,
  mobileOpen,
  onCloseMobile,
}) => {
  const isAdmin = currentUser.role === 'admin';
  const visibleItems = isAdmin
    ? MENU_ITEMS
    : MENU_ITEMS.filter((item) => item.id !== 'pengaturan');

  return (
    <>
      {/* Backdrop layar kecil */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[1px] lg:hidden no-print"
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-espresso text-[#F7EDE2] transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Ornamen gradien maroon atas khas poster Gogs Coffee */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-32 opacity-40"
          style={{
            background: 'radial-gradient(circle at 18% 0%, #7A1C1C 0%, transparent 72%)',
          }}
        />

        {/* Brand Header */}
        <div className="relative flex items-center justify-between border-b border-white/10 px-5 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cream text-maroon shadow-sm ring-1 ring-caramel/40">
              <Coffee className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-wide text-white">GOGS COFFEE</div>
              <div className="text-[11px] font-medium text-[#D2B9A3]">Review Dashboard</div>
            </div>
          </div>

          <button
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-[#D2B9A3] hover:bg-white/10 hover:text-white lg:hidden"
            aria-label="Tutup menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Daftar Menu */}
        <nav className="relative flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectTab(item.id);
                  onCloseMobile();
                }}
                className={`group flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-[13.5px] font-medium transition-all ${
                  active
                    ? 'bg-gradient-to-r from-maroon to-[#5B1715] text-white shadow-sm ring-1 ring-caramel/35'
                    : 'text-[#D7C3B0] hover:bg-espresso-light hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`h-4 w-4 transition-colors ${
                      active ? 'text-[#F5C58E]' : 'text-[#B89D86] group-hover:text-[#F5C58E]'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {item.id === 'ulasan' && typeof totalReviewsBadge === 'number' && totalReviewsBadge > 0 && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      active ? 'bg-white/20 text-white' : 'bg-white/10 text-[#E5D3C3]'
                    }`}
                  >
                    {totalReviewsBadge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Kartu Profil Login (Admin / User) + Tombol Keluar */}
        <div className="relative border-t border-white/10 px-3.5 pt-3">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  isAdmin ? 'bg-maroon text-white' : 'bg-caramel/25 text-caramel-gold'
                }`}
              >
                {isAdmin ? <ShieldCheck className="h-4 w-4" /> : <User className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-white">
                  {currentUser.display_name}
                </div>
                <div className="text-[10px] font-semibold uppercase tracking-wider text-caramel-gold">
                  {isAdmin ? 'Role: Admin' : 'Role: User (Viewer)'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg bg-white/10 p-1.5 text-[#E5D3C3] transition hover:bg-maroon hover:text-white"
              title="Keluar (Logout)"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Footer Info Proyek Kuliah */}
        <div className="relative p-3.5">
          <div className="rounded-xl border border-caramel/25 bg-espresso-light/90 p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-caramel-gold">
                Proyek Kuliah
              </span>
              <Sparkles className="h-3.5 w-3.5 text-caramel-gold" />
            </div>
            <div className="mt-1 text-xs font-semibold text-white">
              Sistem Informasi • Analisis Review
            </div>
            <div className="mt-1 text-[11px] text-[#C8B09A]">
              @gogs.coffee • Karang Tengah
            </div>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-maroon/40 px-2 py-0.5 text-[10.5px] font-medium text-[#F7DFC6]">
              <span>●</span>
              <span>100% Lokal • Rp 0 API</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
