import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { db, getUserById, type UserRow } from '../db/database.js';

export const SESSION_COOKIE = process.env.SESSION_COOKIE_NAME || 'virtual_indore_session';
const SESSION_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const [scheme, salt, expected] = stored.split(':');
  if (scheme !== 'scrypt' || !salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, 'hex');
  return actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer);
}

function tokenHash(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function createSession(reply: FastifyReply, userId: string, request?: FastifyRequest): void {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  db.prepare('INSERT INTO sessions (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)')
    .run(tokenHash(token), userId, expires.toISOString(), now.toISOString());
  reply.setCookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: request?.protocol === 'https',
    path: '/',
    expires,
  });
}

export function clearSession(request: FastifyRequest, reply: FastifyReply): void {
  const token = request.cookies[SESSION_COOKIE];
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
  reply.clearCookie(SESSION_COOKIE, { path: '/' });
}

export function userFromSessionToken(token: string | undefined): UserRow | undefined {
  if (!token) return undefined;
  const session = db.prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash(token)) as { user_id: string; expires_at: string } | undefined;
  if (!session) return undefined;
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash(token));
    return undefined;
  }
  return getUserById(session.user_id);
}

export function currentUser(request: FastifyRequest): UserRow | undefined {
  return userFromSessionToken(request.cookies[SESSION_COOKIE]);
}

export function requireUser(request: FastifyRequest, reply: FastifyReply): UserRow | undefined {
  const user = currentUser(request);
  if (!user) {
    reply.code(401).send({ error: 'Please sign in to continue.' });
    return undefined;
  }
  return user;
}

export function parseCookies(header: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (!rawKey) continue;
    cookies[rawKey] = decodeURIComponent(rest.join('='));
  }
  return cookies;
}
