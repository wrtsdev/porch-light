import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, Response } from 'express';
import type { Knex } from 'knex';
import type { Role, UserProfile } from '../shared/types.js';
import type { AppConfig } from './config.js';
import { nowIso } from './model.js';
import { HttpError, loadProfile } from './services.js';

export const COOKIE = 'pl_sid';
const SESSION_DAYS = 30;

declare module 'express-serve-static-core' {
  interface Request {
    user?: UserProfile | null;
  }
}

const sha256 = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export const hashPassword = (pw: string) => bcrypt.hash(pw, 12);
export const checkPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

export async function startSession(db: Knex, config: AppConfig, res: Response, userId: string, userAgent?: string) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 864e5);
  await db('sessions').insert({ token_hash: sha256(token), user_id: userId, expires_at: expires.toISOString(), created_at: nowIso(), user_agent: userAgent?.slice(0, 255) ?? null });
  res.cookie(COOKIE, token, { httpOnly: true, secure: config.cookieSecure, sameSite: 'lax', expires, path: '/' });
}

export async function endSession(db: Knex, req: Request, res: Response) {
  const token = req.cookies?.[COOKIE];
  if (token) await db('sessions').where({ token_hash: sha256(token) }).delete();
  res.clearCookie(COOKIE, { path: '/' });
}

/** Resolves req.user from the session cookie (never from client-supplied ids). */
export function sessionMiddleware(db: Knex) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    req.user = null;
    const token = req.cookies?.[COOKIE];
    if (typeof token === 'string' && token.length >= 32) {
      const s = await db('sessions').where({ token_hash: sha256(token) }).first();
      if (s && s.expires_at > nowIso()) req.user = await loadProfile(db, s.user_id);
    }
    next();
  };
}

export function requireUser(req: Request) {
  if (!req.user) throw new HttpError(401, 'Please sign in to continue.');
  return req.user;
}

export function requireRole(req: Request, ...roles: Role[]) {
  const u = requireUser(req);
  if (!u.roles.some((r) => roles.includes(r))) throw new HttpError(403, 'Not authorized.');
  return u;
}

/**
 * CSRF defence for cookie auth: state-changing requests must carry the custom
 * X-Requested-With header (cross-site forms cannot set it) and, when present,
 * an Origin matching this site.
 */
export function csrfGuard(config: AppConfig) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (req.get('x-requested-with') !== 'porchlight') return next(new HttpError(403, 'Missing CSRF header'));
    const origin = req.get('origin');
    if (origin && config.env === 'production' && origin !== config.publicOrigin) return next(new HttpError(403, 'Cross-origin request blocked'));
    next();
  };
}

/** Optional HTTP Basic gate for a private staging environment. */
export function stagingGate(config: AppConfig) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!config.stagingBasicAuth || req.path === '/api/health') return next();
    const header = req.get('authorization') ?? '';
    const given = header.startsWith('Basic ') ? Buffer.from(header.slice(6), 'base64').toString() : '';
    const a = Buffer.from(given);
    const b = Buffer.from(config.stagingBasicAuth);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return next();
    res.set('WWW-Authenticate', 'Basic realm="Porch Light staging"').status(401).send('Authentication required');
  };
}
