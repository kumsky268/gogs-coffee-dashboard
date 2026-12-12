import { spawn, type ChildProcess } from 'child_process';
import fs from 'fs';
import path from 'path';
import { buildMapsUrl, config } from './config';

export interface DetectedBrowser {
  channel: 'chrome' | 'msedge';
  name: string;
  exePath: string;
}

export function detectSystemBrowser(): DetectedBrowser | null {
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates: DetectedBrowser[] = [
    {
      channel: 'chrome',
      name: 'Google Chrome',
      exePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    },
    {
      channel: 'chrome',
      name: 'Google Chrome',
      exePath: 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    },
    {
      channel: 'chrome',
      name: 'Google Chrome',
      exePath: path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    },
    {
      channel: 'msedge',
      name: 'Microsoft Edge',
      exePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    },
    {
      channel: 'msedge',
      name: 'Microsoft Edge',
      exePath: 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    },
  ];
  for (const c of candidates) {
    if (c.exePath && fs.existsSync(c.exePath)) return c;
  }
  return null;
}

let activeLoginProc: ChildProcess | null = null;

export interface GoogleAuthStatus {
  hasProfile: boolean;
  loginWindowOpen: boolean;
  browserName: string;
  channel: 'chrome' | 'msedge' | 'chromium';
  profileDir: string;
}

export function getGoogleAuthStatus(): GoogleAuthStatus {
  const detected = detectSystemBrowser();
  const dir = config.browserProfileDir;
  const cookiePaths = [
    path.join(dir, 'Default', 'Network', 'Cookies'),
    path.join(dir, 'Default', 'Cookies'),
  ];
  const hasProfile = cookiePaths.some((p) => {
    try {
      return fs.existsSync(p) && fs.statSync(p).size > 4096;
    } catch {
      return true; // Jika file sedang terkunci oleh Chromium, berarti file sudah ada
    }
  });

  return {
    hasProfile,
    loginWindowOpen: activeLoginProc !== null,
    browserName: detected?.name ?? 'Playwright Chromium',
    channel: detected?.channel ?? 'chromium',
    profileDir: dir,
  };
}

/**
 * Buka jendela Chrome/Edge asli (non-automation) dengan --user-data-dir khusus proyek
 * agar pengguna dapat login akun Google mereka sendiri secara resmi.
 * Setelah jendela ditutup oleh pengguna, callback onClosed dipanggil (otomatis memicu Full Sync).
 */
export function openGoogleLoginWindow(
  cid: string,
  onClosed?: () => void
): { ok: boolean; message: string; status: GoogleAuthStatus } {
  const detected = detectSystemBrowser();
  if (!detected) {
    return {
      ok: false,
      message: 'Google Chrome atau Microsoft Edge tidak ditemukan di Windows.',
      status: getGoogleAuthStatus(),
    };
  }

  if (activeLoginProc) {
    return {
      ok: true,
      message: `Jendela ${detected.name} untuk Login Google sudah terbuka. Silakan login lalu tutup jendela tersebut setelah halaman Gogs Coffee muncul.`,
      status: getGoogleAuthStatus(),
    };
  }

  fs.mkdirSync(config.browserProfileDir, { recursive: true });
  const mapsTarget = buildMapsUrl(cid);
  const loginUrl = `https://accounts.google.com/ServiceLogin?hl=id&continue=${encodeURIComponent(mapsTarget)}`;

  const child = spawn(
    detected.exePath,
    [
      `--user-data-dir=${config.browserProfileDir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--new-window',
      '--lang=id-ID',
      loginUrl,
    ],
    {
      detached: false,
      stdio: 'ignore',
    }
  );

  activeLoginProc = child;

  child.on('close', () => {
    activeLoginProc = null;
    onClosed?.();
  });

  child.on('error', () => {
    activeLoginProc = null;
  });

  return {
    ok: true,
    message: `Jendela ${detected.name} telah dibuka. Silakan login akun Google Anda, tunggu hingga profil Gogs Coffee tampil penuh, lalu TUTUP jendela browser tersebut untuk menarik seluruh 155+ ulasan otomatis.`,
    status: getGoogleAuthStatus(),
  };
}

export function clearGoogleAuthProfile(): { ok: boolean; message: string } {
  if (activeLoginProc) {
    return {
      ok: false,
      message: 'Tutup jendela browser Login Google terlebih dahulu sebelum menghapus sesi.',
    };
  }
  try {
    if (fs.existsSync(config.browserProfileDir)) {
      fs.rmSync(config.browserProfileDir, { recursive: true, force: true });
    }
    return { ok: true, message: 'Sesi profil browser Google berhasil dihapus.' };
  } catch (err) {
    return {
      ok: false,
      message: `Gagal menghapus folder profil (${(err as Error).message}).`,
    };
  }
}
