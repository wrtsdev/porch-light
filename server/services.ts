import crypto from 'node:crypto';
import type { Knex } from 'knex';
import { DEFAULT_MONETIZATION } from '../shared/monetization.js';
import type { MonetizationConfig, Role, Transaction, UserProfile } from '../shared/types.js';
import { nowIso } from './model.js';

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const newId = (prefix: string) => `${prefix}-${crypto.randomBytes(9).toString('base64url')}`;

export async function getConfig(db: Knex): Promise<MonetizationConfig> {
  const row = await db('app_config').where({ key: 'monetization' }).first();
  return row ? { ...DEFAULT_MONETIZATION, ...JSON.parse(row.value) } : DEFAULT_MONETIZATION;
}

export async function setConfig(db: Knex, cfg: MonetizationConfig) {
  const value = JSON.stringify(cfg);
  const exists = await db('app_config').where({ key: 'monetization' }).first();
  if (exists) await db('app_config').where({ key: 'monetization' }).update({ value, updated_at: nowIso() });
  else await db('app_config').insert({ key: 'monetization', value, updated_at: nowIso() });
}

/** Assemble the public profile, including server-computed entitlements and balance. */
export async function loadProfile(db: Knex, userId: string): Promise<UserProfile | null> {
  const u = await db('users').where({ id: userId }).first();
  if (!u) return null;
  const [roles, sub, bal, ents] = await Promise.all([
    db('user_roles').where({ user_id: userId }).pluck('role_id'),
    db('subscriptions').where({ user_id: userId }).orderBy('created_at', 'desc').first(),
    db('credit_balances').where({ user_id: userId }).first(),
    db('entitlements').where({ user_id: userId }),
  ]);
  const active = sub && sub.status === 'active' && (!sub.renews_at || sub.renews_at > nowIso());
  return {
    id: u.id,
    email: u.email,
    displayName: u.display_name,
    roles: roles as Role[],
    subscription: sub ? { plan: sub.plan, status: active ? 'active' : sub.status === 'active' ? 'canceled' : sub.status, renewsAt: sub.renews_at } : { plan: 'none', status: 'none', renewsAt: null },
    creditBalance: bal?.balance ?? 0,
    unlockedEpisodeIds: ents.filter((e: { kind: string }) => e.kind === 'episode').map((e: { target_id: string }) => e.target_id),
    unlockedSeriesIds: ents.filter((e: { kind: string }) => e.kind === 'series').map((e: { target_id: string }) => e.target_id),
    referralCode: u.referral_code,
    notificationPrefs: JSON.parse(u.notification_prefs),
    privacy: JSON.parse(u.privacy),
  };
}

/**
 * Record a (simulated) transaction and apply a credit delta atomically.
 * Refuses to take the balance below zero. Idempotent when a key is supplied.
 */
export async function applyCredits(
  db: Knex,
  userId: string,
  tx: Omit<Transaction, 'id' | 'createdAt' | 'simulated'>,
  opts: { idempotencyKey?: string; onApplied?: (trx: Knex.Transaction) => Promise<void> } = {},
) {
  return db.transaction(async (trx) => {
    if (opts.idempotencyKey) {
      const dup = await trx('transactions').where({ idempotency_key: opts.idempotencyKey }).first();
      if (dup) {
        if (dup.user_id !== userId) throw new HttpError(409, 'Idempotency key conflict');
        return { duplicate: true };
      }
    }
    const q = trx('credit_balances').where({ user_id: userId });
    // Row lock on MySQL prevents concurrent double-spend; SQLite serializes writes already.
    if ((trx.client as { config: { client: string } }).config.client === 'mysql2') q.forUpdate();
    const balRow = await q.first();
    const balance = balRow?.balance ?? 0;
    if (balance + tx.credits < 0) throw new HttpError(402, 'Not enough credits.');
    const txId = newId('txn');
    const at = nowIso();
    await trx('transactions').insert({
      id: txId,
      user_id: userId,
      kind: tx.kind,
      description: tx.description.slice(0, 255),
      amount_usd: tx.amountUsd,
      credits: tx.credits,
      simulated: true,
      idempotency_key: opts.idempotencyKey ?? null,
      created_at: at,
    });
    if (tx.credits !== 0) {
      await trx('credit_ledger').insert({ id: newId('led'), user_id: userId, delta: tx.credits, reason: tx.kind, transaction_id: txId, created_at: at });
      if (balRow) await trx('credit_balances').where({ user_id: userId }).update({ balance: balance + tx.credits, updated_at: at });
      else await trx('credit_balances').insert({ user_id: userId, balance: tx.credits, updated_at: at });
    }
    await opts.onApplied?.(trx);
    return { duplicate: false, transactionId: txId };
  });
}

export async function grantEntitlement(db: Knex | Knex.Transaction, userId: string, kind: 'episode' | 'series', targetId: string, source: string) {
  const exists = await db('entitlements').where({ user_id: userId, kind, target_id: targetId }).first();
  if (!exists) await db('entitlements').insert({ id: newId('ent'), user_id: userId, kind, target_id: targetId, source, created_at: nowIso() });
}

export async function audit(db: Knex, actor: string, action: string, target: string, ip?: string) {
  await db('audit_logs').insert({ id: newId('aud'), actor, action, target: target.slice(0, 255), ip: ip ?? null, at: nowIso() });
}

/** HMAC-signed, short-lived media tokens so playable URLs are never public. */
export function signMedia(secret: string, assetKey: string, userId: string | null, ttlSec = 3600) {
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const payload = `${assetKey}.${userId ?? 'anon'}.${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  return `${Buffer.from(payload).toString('base64url')}.${sig}`;
}

export function verifyMedia(secret: string, token: string): { assetKey: string; userId: string | null } | null {
  const [p, sig] = token.split('.');
  if (!p || !sig) return null;
  const payload = Buffer.from(p, 'base64url').toString();
  const expect = crypto.createHmac('sha256', secret).update(payload).digest('base64url');
  if (expect.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(expect), Buffer.from(sig))) return null;
  const parts = payload.split('.');
  const exp = Number(parts.pop());
  const user = parts.pop()!;
  if (!exp || exp < Date.now() / 1000) return null;
  return { assetKey: parts.join('.'), userId: user === 'anon' ? null : user };
}
