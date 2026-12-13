import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, KeyRound, Lock, LogIn, ShieldCheck, User, UserPlus } from 'lucide-react';
import { loginAccountApi, registerUserAccountApi } from '../api';
import type { AccountUser } from '../types';
import { BotanicalSprig, GogsBadgeLogo } from './BrandDecor';

interface LoginViewProps {
  onLoginSuccess: (user: AccountUser) => void;
}

export const LoginView: React.FC<LoginViewProps> = ({ onLoginSuccess }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === 'login') {
        const res = await loginAccountApi(username, password);
        onLoginSuccess(res.user);
      } else {
        const res = await registerUserAccountApi(username, displayName || username, password);
        onLoginSuccess(res.user);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const quickFill = (role: 'admin' | 'user') => {
    setMode('login');
    setError(null);
    if (role === 'admin') {
      setUsername('admin');
      setPassword('gogsadmin123');
    } else {
      setUsername('user');
      setPassword('gogsuser123');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-8 text-espresso">
      <div className="poster-grid-bg relative w-full max-w-[440px] overflow-hidden rounded-[28px] border border-cream-border bg-[#FCEEE2] px-7 py-8 shadow-poster">
        {/* Ornamen Wave Maroon Atas */}
        <svg
          viewBox="0 0 460 105"
          className="pointer-events-none absolute inset-x-0 top-0 w-full"
          aria-hidden="true"
        >
          <path d="M0 0 H165 C172 45, 120 62, 88 38 C55 14, 34 62, 0 74 Z" fill="#7A1C1C" />
          <path
            d="M0 86 C44 68, 62 22, 98 48 C134 74, 180 48, 184 0"
            fill="none"
            stroke="#C88A5B"
            strokeWidth="1.6"
          />
          <path d="M460 0 H295 C288 45, 340 62, 372 38 C405 14, 426 62, 460 74 Z" fill="#7A1C1C" />
          <path
            d="M460 86 C416 68, 398 22, 362 48 C326 74, 280 48, 276 0"
            fill="none"
            stroke="#C88A5B"
            strokeWidth="1.6"
          />
        </svg>

        {/* Ornamen Botanical */}
        <div className="pointer-events-none absolute -left-3 top-[48%] w-14 opacity-80">
          <BotanicalSprig className="h-auto w-full" />
        </div>
        <div className="pointer-events-none absolute -right-3 top-[48%] w-14 opacity-80">
          <BotanicalSprig flip className="h-auto w-full" />
        </div>

        <div className="relative z-10 flex flex-col items-center text-center">
          <GogsBadgeLogo className="w-28" />

          <h1 className="mt-3.5 text-xl font-extrabold text-maroon">
            Dashboard Review Google Maps
          </h1>
          <p className="mt-1 text-xs font-medium text-espresso-muted">
            Portal Pemantauan Ulasan &amp; Sentimen Real-Time — Gogs Coffee
          </p>

          {/* Kartu Form Login / Register */}
          <div className="mt-5 w-full rounded-2xl border border-cream-border bg-white p-5 text-left shadow-md">
            {/* Switch Mode */}
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-cream p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  mode === 'login'
                    ? 'bg-maroon text-white shadow-sm'
                    : 'text-espresso-muted hover:text-espresso'
                }`}
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Masuk</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${
                  mode === 'register'
                    ? 'bg-maroon text-white shadow-sm'
                    : 'text-espresso-muted hover:text-espresso'
                }`}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Daftar User</span>
              </button>
            </div>

            {error && (
              <div className="mt-3.5 flex items-start gap-2 rounded-xl border border-sentiment-neg/30 bg-sentiment-negBg px-3 py-2 text-xs font-semibold text-sentiment-neg">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-bold text-espresso">
                    Nama Lengkap / Panggilan
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Contoh: Staf Operasional Gogs"
                    className="mt-1 w-full rounded-xl border border-cream-border bg-cream/50 px-3.5 py-2 text-xs font-semibold text-espresso focus:border-maroon focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-espresso">Username</label>
                <div className="relative mt-1">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-espresso-muted" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={mode === 'login' ? 'Masukkan username (admin / user)' : 'Contoh: staf_gogs'}
                    className="w-full rounded-xl border border-cream-border bg-cream/50 py-2 pl-9 pr-3 text-xs font-semibold text-espresso focus:border-maroon focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-espresso">Password</label>
                <div className="relative mt-1">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-espresso-muted" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full rounded-xl border border-cream-border bg-cream/50 py-2 pl-9 pr-9 text-xs font-semibold text-espresso focus:border-maroon focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-espresso-muted hover:text-espresso"
                    aria-label="Tampilkan password"
                  >
                    {showPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div className="rounded-xl bg-cream/80 px-3 py-2 text-[11px] leading-snug text-espresso-muted">
                  Akun pendaftaran mandiri akan berstatus <strong>User (Viewer)</strong> untuk melihat grafik analitik &amp; mengunduh laporan CSV tanpa mengubah pengaturan sistem.
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-maroon px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition hover:bg-maroon-dark disabled:opacity-60"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {busy
                    ? 'Memproses...'
                    : mode === 'login'
                      ? 'Masuk ke Dashboard'
                      : 'Daftar & Masuk sebagai User'}
                </span>
              </button>
            </form>

            {/* Tombol Isi Cepat untuk Kemudahan Presentasi / Demo Kuliah */}
            <div className="mt-4 border-t border-cream-border pt-3.5">
              <div className="text-[11px] font-bold text-espresso-muted">
                Akses Cepat Demo Presentasi:
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => quickFill('admin')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-maroon/30 bg-maroon-soft px-2.5 py-1.5 text-[11px] font-bold text-maroon transition hover:bg-maroon hover:text-white"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  <span>Isi Akun Admin</span>
                </button>
                <button
                  type="button"
                  onClick={() => quickFill('user')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-cream-border bg-cream px-2.5 py-1.5 text-[11px] font-bold text-espresso transition hover:border-caramel"
                >
                  <User className="h-3.5 w-3.5 text-caramel" />
                  <span>Isi Akun User</span>
                </button>
              </div>
            </div>
          </div>

          <div className="mt-4 text-[11px] font-medium text-espresso-muted">
            Halaman Scan Pelanggan (<a href="/qr" className="font-bold text-maroon underline">/qr</a>) tetap dapat diakses langsung tanpa login.
          </div>
        </div>
      </div>
    </div>
  );
};
