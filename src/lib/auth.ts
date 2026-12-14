import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
export const SESSION_COOKIE = 'estate_session';
export const SESSION_SECONDS = 8 * 60 * 60;
export const USER_ROLES = ['ADMIN', 'MANAGER', 'FIELD_STAFF'] as const;
export type UserRole = (typeof USER_ROLES)[number];
type AccountSession = { accountId: string; sessionVersion: number };
export interface Session { username: string; role: UserRole; expiresAt: number; account?: AccountSession }
export interface StoredAuthAccount { id: string; username: string; role: UserRole; passwordHash: string; active: boolean; sessionVersion?: number }

export function getAdminUsername(): string {
  return process.env.ESTATE_ADMIN_USERNAME || 'Admin';
}

function secret() {
  const value = process.env.ESTATE_SESSION_SECRET || process.env.JWT_SECRET;
  if (!value || value.length < 32) throw new Error('Server authentication is not configured.');
  // Password rotation also invalidates previously issued sessions.
  return createHmac('sha256', value).update(process.env.ESTATE_ADMIN_PASSWORD_HASH || '').digest('hex');
}

function equal(left: string, right: string) {
  const a = Buffer.from(left); const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Hash a plaintext password with a random 16-byte salt using scrypt. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}

/** Verify a plaintext password against a stored salt:hash value in constant time. */
export function verifyPasswordHash(password: string, configured: string): boolean {
  const [salt, hash] = configured.split(':');
  if (!salt || !hash || !/^[a-f0-9]{128}$/.test(hash)) return false;
  const candidate = scryptSync(password, salt, 64).toString('hex');
  return equal(candidate, hash);
}

export function verifyCredentials(username: unknown, password: unknown): boolean {
  const configured = process.env.ESTATE_ADMIN_PASSWORD_HASH;
  if (!configured) throw new Error('Server authentication is not configured.');
  secret();
  if (typeof username !== 'string' || typeof password !== 'string' || password.length > 1024) return false;
  const [, hash] = configured.split(':');
  if (!configured.includes(':') || !hash || !/^[a-f0-9]{128}$/.test(hash)) {
    throw new Error('Invalid server authentication configuration.');
  }
  return equal(username, getAdminUsername()) && verifyPasswordHash(password, configured);
}

/**
 * Authenticate either the configured primary Admin account or an active user account
 * resolved by the caller-supplied lookup function.
 */
export function authenticateCredentials(
  username: unknown,
  password: unknown,
  lookupAccount?: (username: string) => StoredAuthAccount | undefined
): { username: string; role: UserRole; account?: AccountSession } | null {
  if (verifyCredentials(username, password)) {
    return { username: getAdminUsername(), role: 'ADMIN' };
  }
  if (typeof username !== 'string' || typeof password !== 'string' || password.length > 1024) {
    return null;
  }
  const trimmed = username.trim();
  if (!trimmed || !lookupAccount) return null;
  const account = lookupAccount(trimmed);
  if (!account || !account.active) return null;
  if (!verifyPasswordHash(password, account.passwordHash)) return null;
  return { username: account.username, role: account.role, account: { accountId: account.id, sessionVersion: account.sessionVersion ?? 0 } };
}

export function createSession(username: string, now = Date.now(), role: UserRole = 'ADMIN', account?: AccountSession): string {
  const payload = Buffer.from(JSON.stringify({ username, role, account, expiresAt: now + SESSION_SECONDS * 1000 })).toString('base64url');
  return `${payload}.${createHmac('sha256', secret()).update(payload).digest('base64url')}`;
}

export function readSession(token: string | undefined, now = Date.now()): Session | null {
  if (!token || token.length > 2048) return null;
  try {
    const parts = token.split('.');
    if (parts.length !== 2 || !equal(parts[1], createHmac('sha256', secret()).update(parts[0]).digest('base64url'))) return null;
    const session = JSON.parse(Buffer.from(parts[0], 'base64url').toString()) as Session;
    return typeof session.username === 'string' &&
      session.username.trim().length > 0 &&
      USER_ROLES.includes(session.role) &&
      Number.isFinite(session.expiresAt) &&
      session.expiresAt > now
      ? session
      : null;
  } catch { return null; }
}
