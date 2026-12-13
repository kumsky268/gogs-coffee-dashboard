import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db';
import type { AccountUser, UserRole } from './types';

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin', 'user')),
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hexHash] = stored.split(':');
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function getAuthSecret(): string {
  const fromEnv = (process.env.AUTH_SECRET || '').trim();
  if (fromEnv.length >= 16) return fromEnv;
  const row = db.prepare("SELECT value FROM app_meta WHERE key = 'auth_secret'").get() as
    | { value: string }
    | undefined;
  if (row?.value) return row.value;
  const generated = crypto.randomBytes(32).toString('hex');
  db.prepare("INSERT OR REPLACE INTO app_meta (key, value) VALUES ('auth_secret', ?)").run(generated);
  return generated;
}

const AUTH_SECRET = getAuthSecret();
const TOKEN_TTL_MS = 7 * 24 * 3_600_000; // 7 hari

/** Inisialisasi akun default Admin & User jika tabel users masih kosong. */
export function ensureDefaultAccounts(): void {
  const countRow = db.prepare('SELECT COUNT(*) c FROM users').get() as { c: number };
  if (countRow.c > 0) {
    db.prepare(
      "UPDATE users SET display_name = 'Staf Operasional' WHERE username = 'user' AND display_name = 'Pengunjung Analitik (User)'"
    ).run();
    return;
  }

  const now = new Date().toISOString();
  const adminPass = (process.env.ADMIN_DEFAULT_PASSWORD || 'gogsadmin123').trim();
  const userPass = (process.env.USER_DEFAULT_PASSWORD || 'gogsuser123').trim();

  const stmt = db.prepare(
    `INSERT INTO users (username, display_name, role, password_hash, created_at)
     VALUES (@username, @display_name, @role, @password_hash, @created_at)`
  );

  stmt.run({
    username: 'admin',
    display_name: 'Admin Gogs Coffee',
    role: 'admin',
    password_hash: hashPassword(adminPass),
    created_at: now,
  });

  stmt.run({
    username: 'user',
    display_name: 'Staf Operasional',
    role: 'user',
    password_hash: hashPassword(userPass),
    created_at: now,
  });

  console.log('[USER-AUTH] Akun awal berhasil dibuat: admin (role: admin) & user (role: user)');
}

ensureDefaultAccounts();

interface UserRow extends AccountUser {
  password_hash: string;
}

function toSafeUser(row: UserRow): AccountUser {
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    role: row.role,
    created_at: row.created_at,
  };
}

interface TokenPayload {
  uid: number;
  usr: string;
  role: UserRole;
  exp: number;
}

export function signAuthToken(user: AccountUser): string {
  const payload: TokenPayload = {
    uid: user.id,
    usr: user.username,
    role: user.role,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAuthToken(token: string | null | undefined): AccountUser | null {
  if (!token) return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', AUTH_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.uid || !parsed.exp || Date.now() > parsed.exp) return null;
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(parsed.uid) as UserRow | undefined;
    if (!row) return null;
    return toSafeUser(row);
  } catch {
    return null;
  }
}

export function extractTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  if (typeof req.query.token === 'string' && req.query.token.trim()) {
    return req.query.token.trim();
  }
  return null;
}

export interface AuthedRequest extends Request {
  authUser?: AccountUser;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractTokenFromRequest(req);
  const user = verifyAuthToken(token);
  if (!user) {
    res.status(401).json({
      ok: false,
      message: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.',
    });
    return;
  }
  req.authUser = user;
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractTokenFromRequest(req);
  const user = verifyAuthToken(token);
  if (!user) {
    res.status(401).json({
      ok: false,
      message: 'Sesi login tidak valid atau telah berakhir. Silakan masuk kembali.',
    });
    return;
  }
  if (user.role !== 'admin') {
    res.status(403).json({
      ok: false,
      message: 'Akses ditolak: fitur ini hanya dapat dijalankan oleh akun berstatus Admin.',
    });
    return;
  }
  req.authUser = user;
  next();
}

export function authenticateAccount(
  usernameRaw: string,
  passwordRaw: string
): { ok: true; user: AccountUser; token: string } | { ok: false; message: string } {
  const username = usernameRaw.trim().toLowerCase();
  if (!username || !passwordRaw) {
    return { ok: false, message: 'Username dan password wajib diisi.' };
  }
  const row = db
    .prepare('SELECT * FROM users WHERE LOWER(username) = ?')
    .get(username) as UserRow | undefined;
  if (!row || !verifyPassword(passwordRaw, row.password_hash)) {
    return { ok: false, message: 'Username atau password yang Anda masukkan salah.' };
  }
  const user = toSafeUser(row);
  return { ok: true, user, token: signAuthToken(user) };
}

export function createAccount(params: {
  username: string;
  displayName: string;
  password: string;
  role: UserRole;
}): { ok: true; user: AccountUser; token: string } | { ok: false; message: string } {
  const username = params.username.trim().toLowerCase();
  const displayName = (params.displayName.trim() || username).slice(0, 80);
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
    return {
      ok: false,
      message: 'Username harus 3–32 karakter (huruf kecil, angka, titik, garis bawah, atau strip tanpa spasi).',
    };
  }
  if (!params.password || params.password.length < 6) {
    return { ok: false, message: 'Password minimal harus terdiri dari 6 karakter.' };
  }
  const exists = db.prepare('SELECT 1 FROM users WHERE LOWER(username) = ?').get(username);
  if (exists) {
    return { ok: false, message: `Username "${username}" sudah terdaftar, silakan pilih username lain.` };
  }

  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO users (username, display_name, role, password_hash, created_at)
       VALUES (@username, @display_name, @role, @password_hash, @created_at)`
    )
    .run({
      username,
      display_name: displayName,
      role: params.role,
      password_hash: hashPassword(params.password),
      created_at: now,
    });

  const user: AccountUser = {
    id: Number(info.lastInsertRowid),
    username,
    display_name: displayName,
    role: params.role,
    created_at: now,
  };
  return { ok: true, user, token: signAuthToken(user) };
}

export function changeAccountPassword(
  userId: number,
  currentPassword: string,
  newPassword: string
): { ok: boolean; message: string } {
  if (!newPassword || newPassword.length < 6) {
    return { ok: false, message: 'Password baru minimal harus terdiri dari 6 karakter.' };
  }
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as UserRow | undefined;
  if (!row) return { ok: false, message: 'Akun pengguna tidak ditemukan.' };
  if (!verifyPassword(currentPassword, row.password_hash)) {
    return { ok: false, message: 'Password lama tidak sesuai.' };
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), userId);
  return { ok: true, message: 'Password berhasil diperbarui.' };
}

export function listAccounts(): AccountUser[] {
  const rows = db.prepare('SELECT * FROM users ORDER BY role ASC, id ASC').all() as UserRow[];
  return rows.map(toSafeUser);
}

export function deleteAccountById(
  targetId: number,
  actorId: number
): { ok: boolean; message: string } {
  if (targetId === actorId) {
    return { ok: false, message: 'Anda tidak dapat menghapus akun yang sedang Anda gunakan sendiri.' };
  }
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(targetId) as UserRow | undefined;
  if (!target) return { ok: false, message: 'Akun tidak ditemukan.' };

  if (target.role === 'admin') {
    const adminCount = (
      db.prepare("SELECT COUNT(*) c FROM users WHERE role = 'admin'").get() as { c: number }
    ).c;
    if (adminCount <= 1) {
      return { ok: false, message: 'Tidak dapat menghapus satu-satunya akun Admin yang tersisa.' };
    }
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  return { ok: true, message: `Akun "${target.username}" (${target.role}) berhasil dihapus.` };
}
