import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import type { Knex } from 'knex';
import { decideAccess } from '../shared/monetization.js';
import type { Character, Episode, Series } from '../shared/types.js';
import { ROOT, type AppConfig } from './config.js';
import { checkPassword, endSession, requireRole, requireUser, startSession } from './auth.js';
import { TABLE, fromRow, nowIso, toRow } from './model.js';
import { configPatch, episodeSchema, eventsSchema, profilePatch, progressSchema, resourceSchemas, seriesSchema, signInSchema, signUpSchema } from './schemas.js';
import { HttpError, applyCredits, audit, getConfig, grantEntitlement, loadProfile, newId, setConfig, signMedia, verifyMedia } from './services.js';
import { ensureUser } from './seed.js';
import { BUNNY_TUS_ENDPOINT, bunnyReady, createBunnyVideo, getBunnyVideo, listBunnyVideos, loadBunny, publicView, saveBunny, signBunnyHls, tusCredentials } from './videoService.js';
import { z } from 'zod';

const DEMO_VIDEO = path.join(ROOT, 'src', 'assets', 'demo-ctl.mp4');
const IMAGE_MAGIC: Record<string, (b: Buffer) => boolean> = {
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const VIDEO_MAGIC: Record<string, (b: Buffer) => boolean> = {
  'video/mp4': (b) => b.subarray(4, 8).toString('latin1') === 'ftyp',
  'video/quicktime': (b) => ['ftyp', 'moov', 'wide', 'mdat'].includes(b.subarray(4, 8).toString('latin1')),
  'video/webm': (b) => b.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])),
};

const parse = <T>(schema: z.ZodType<T>, body: unknown): T => {
  const r = schema.safeParse(body);
  if (!r.success) throw new HttpError(400, `Invalid input: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ').slice(0, 300)}`);
  return r.data;
};

export function apiRouter(db: Knex, config: AppConfig) {
  const r = Router();
  const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: config.env === 'test' ? 1000 : 20, standardHeaders: 'draft-7', legacyHeaders: false });

  r.get('/health', async (_req, res) => {
    await db.raw('select 1');
    res.json({ ok: true, at: nowIso() });
  });

  // ---------------- auth ----------------
  r.get('/auth/session', (req, res) => res.json(req.user ?? null));

  r.post('/auth/signup', authLimiter, async (req, res) => {
    const b = parse(signUpSchema, req.body);
    if (await db('users').where({ email: b.email }).first()) throw new HttpError(409, 'An account with that email already exists.');
    const id = await ensureUser(db, b.email, b.password, b.displayName, ['viewer']);
    const cfg = await getConfig(db);
    if (b.referralCode) {
      const ref = await db('users').where({ referral_code: b.referralCode }).whereNot({ id }).first();
      if (ref) {
        await db('users').where({ id }).update({ referred_by: ref.id });
        await applyCredits(db, ref.id, { kind: 'referral', description: 'Referral reward', amountUsd: 0, credits: cfg.referralRewardCredits });
        await applyCredits(db, id, { kind: 'referral', description: 'Welcome referral bonus', amountUsd: 0, credits: cfg.referralRewardCredits });
      }
    }
    await startSession(db, config, res, id, req.get('user-agent'));
    res.status(201).json(await loadProfile(db, id));
  });

  r.post('/auth/signin', authLimiter, async (req, res) => {
    const b = parse(signInSchema, req.body);
    const u = await db('users').where({ email: b.email }).first();
    // Constant-ish time: always run a bcrypt compare.
    const ok = await checkPassword(b.password, u?.password_hash ?? '$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv');
    if (!u || !ok) throw new HttpError(401, 'Email or password is incorrect.');
    await startSession(db, config, res, u.id, req.get('user-agent'));
    res.json(await loadProfile(db, u.id));
  });

  r.post('/auth/signout', async (req, res) => {
    await endSession(db, req, res);
    res.status(204).end();
  });

  r.patch('/me', async (req, res) => {
    const u = requireUser(req);
    const b = parse(profilePatch, req.body);
    const patch: Record<string, unknown> = { updated_at: nowIso() };
    if (b.displayName) patch.display_name = b.displayName;
    if (b.notificationPrefs) patch.notification_prefs = JSON.stringify(b.notificationPrefs);
    if (b.privacy) patch.privacy = JSON.stringify(b.privacy);
    await db('users').where({ id: u.id }).update(patch);
    res.json(await loadProfile(db, u.id));
  });

  r.post('/me/delete-request', async (req, res) => {
    const u = requireUser(req);
    await db('users').where({ id: u.id }).update({ deletion_requested_at: nowIso() });
    await audit(db, u.email, 'account.deletion_requested', u.id, req.ip);
    res.status(202).json({ ok: true });
  });

  // ---------------- catalog ----------------
  const isStaff = (req: Request) => !!req.user?.roles.some((x) => x === 'admin' || x === 'producer' || x === 'analyst');

  r.get('/series', async (req, res) => {
    const q = db('series').orderBy('trending_score', 'desc');
    if (!(req.query.includeArchived && isStaff(req))) q.where({ archived: false });
    res.json((await q).map((row) => fromRow<Series>('series', row)));
  });

  r.get('/episodes', async (req, res) => {
    const q = db('episodes').orderBy([{ column: 'season' }, { column: 'number' }]);
    if (typeof req.query.seriesId === 'string') q.where({ series_id: req.query.seriesId });
    // Never leak captions/asset ids publicly; playback goes through /playback.
    const rows = (await q).map((row) => fromRow<Episode>('episodes', row));
    res.json(isStaff(req) ? rows : rows.map((e) => ({ ...e, captionsVtt: e.captionsVtt ? 'present' : null, videoAssetId: e.videoAssetId ? 'present' : null, videoUrl: e.videoUrl ? 'present' : null })));
  });

  r.get('/characters', async (req, res) => {
    const q = db(TABLE.characters).select('id', 'series_id', 'name', 'description', 'personality', 'biography');
    if (typeof req.query.seriesId === 'string') q.where({ series_id: req.query.seriesId });
    res.json((await q).map((c) => ({ id: c.id, seriesId: c.series_id, name: c.name, description: c.description, personality: c.personality, biography: c.biography })));
  });

  /** Server-side entitlement check, then a short-lived signed media URL. */
  r.get('/episodes/:id/playback', async (req, res) => {
    const row = await db('episodes').where({ id: req.params.id }).first();
    if (!row) throw new HttpError(404, 'Episode not found');
    const ep = fromRow<Episode>('episodes', row);
    const d = decideAccess(ep, req.user ?? null, await getConfig(db));
    if (!d.allowed) return res.json({ allowed: false, reason: d.reason, priceCredits: d.priceCredits });
    let key: string | null = null;
    const captionsUrl = ep.captionsVtt ? `/api/episodes/${ep.id}/captions.vtt` : undefined;
    if (ep.videoAssetId) {
      const asset = await db('media_assets').where({ id: ep.videoAssetId }).first();
      if (asset?.storage === 'bunny') {
        const { settings } = await loadBunny(db);
        if (!bunnyReady(settings)) return res.json({ allowed: false, reason: 'no-media', priceCredits: 0 });
        // Signed directory token: 1 hour, covers every HLS rendition and segment of this video only.
        return res.json({ allowed: true, reason: d.reason, priceCredits: 0, src: signBunnyHls(settings.cdnHostname, asset.storage_key, settings.tokenKey), captionsUrl });
      }
      key = `asset:${ep.videoAssetId}`;
    }
    else if (ep.videoUrl === 'demo://chasing-the-light') key = 'demo:ctl';
    else if (ep.videoUrl?.startsWith('https://')) return res.json({ allowed: true, reason: d.reason, priceCredits: 0, src: ep.videoUrl, captionsUrl: ep.captionsVtt ? `/api/episodes/${ep.id}/captions.vtt` : undefined });
    if (!key) return res.json({ allowed: false, reason: 'no-media', priceCredits: 0 });
    const token = signMedia(config.sessionSecret, key, req.user?.id ?? null);
    res.json({ allowed: true, reason: d.reason, priceCredits: 0, src: `/api/media/${token}`, captionsUrl: ep.captionsVtt ? `/api/episodes/${ep.id}/captions.vtt` : undefined });
  });

  r.get('/episodes/:id/captions.vtt', async (req, res) => {
    const row = await db('episodes').where({ id: req.params.id }).first();
    if (!row?.captions_vtt) throw new HttpError(404, 'No captions');
    const ep = fromRow<Episode>('episodes', row);
    if (!decideAccess(ep, req.user ?? null, await getConfig(db)).allowed) throw new HttpError(403, 'Locked');
    res.type('text/vtt').send(row.captions_vtt);
  });

  r.get('/media/:token', async (req, res) => {
    const v = verifyMedia(config.sessionSecret, req.params.token);
    if (!v) throw new HttpError(403, 'Media link expired');
    res.set('Cache-Control', 'private, max-age=3600');
    if (v.assetKey === 'demo:ctl') return res.sendFile(DEMO_VIDEO);
    const asset = await db('media_assets').where({ id: v.assetKey.replace(/^asset:/, '') }).first();
    if (!asset) throw new HttpError(404, 'Missing media');
    const file = path.resolve(config.uploadDir, asset.storage_key);
    if (!file.startsWith(path.resolve(config.uploadDir))) throw new HttpError(400, 'Bad path');
    res.type(asset.mime).sendFile(file);
  });

  // ---------------- viewer state ----------------
  r.get('/me/progress', async (req, res) => {
    if (!req.user) return res.json([]);
    const rows = await db('viewing_history').where({ user_id: req.user.id });
    res.json(rows.map((x) => ({ episodeId: x.episode_id, seriesId: x.series_id, positionSec: x.position_sec, durationSec: x.duration_sec, completed: !!x.completed, updatedAt: x.updated_at })));
  });
  r.put('/me/progress', async (req, res) => {
    const u = requireUser(req);
    const b = parse(progressSchema, req.body);
    const row = { user_id: u.id, episode_id: b.episodeId, series_id: b.seriesId, position_sec: b.positionSec, duration_sec: b.durationSec, completed: b.completed, updated_at: nowIso() };
    await db('viewing_history').insert(row).onConflict(['user_id', 'episode_id']).merge();
    res.status(204).end();
  });
  r.get('/me/watchlist', async (req, res) => {
    if (!req.user) return res.json([]);
    res.json(await db('watchlists').where({ user_id: req.user.id }).orderBy('created_at', 'desc').pluck('series_id'));
  });
  r.post('/me/watchlist/toggle', async (req, res) => {
    const u = requireUser(req);
    const { seriesId } = parse(z.object({ seriesId: z.string().max(64) }), req.body);
    if (!(await db('series').where({ id: seriesId }).first())) throw new HttpError(404, 'Series not found');
    const del = await db('watchlists').where({ user_id: u.id, series_id: seriesId }).delete();
    if (!del) await db('watchlists').insert({ user_id: u.id, series_id: seriesId, created_at: nowIso() });
    res.json(await db('watchlists').where({ user_id: u.id }).orderBy('created_at', 'desc').pluck('series_id'));
  });
  r.get('/me/likes', async (req, res) => {
    if (!req.user) return res.json([]);
    res.json(await db('likes').where({ user_id: req.user.id }).pluck('episode_id'));
  });
  r.post('/me/likes/toggle', async (req, res) => {
    const u = requireUser(req);
    const { episodeId } = parse(z.object({ episodeId: z.string().max(64) }), req.body);
    if (!(await db('episodes').where({ id: episodeId }).first())) throw new HttpError(404, 'Episode not found');
    const del = await db('likes').where({ user_id: u.id, episode_id: episodeId }).delete();
    if (!del) await db('likes').insert({ user_id: u.id, episode_id: episodeId, created_at: nowIso() });
    res.json(await db('likes').where({ user_id: u.id }).pluck('episode_id'));
  });

  // ---------------- commerce (SIMULATED) ----------------
  const idem = (req: Request) => {
    const k = req.get('idempotency-key');
    return k && /^[A-Za-z0-9_-]{8,128}$/.test(k) ? k : undefined;
  };

  r.get('/commerce/config', async (_req, res) => res.json(await getConfig(db)));

  r.post('/commerce/subscribe', async (req, res) => {
    const u = requireUser(req);
    const { plan } = parse(z.object({ plan: z.enum(['monthly', 'annual']) }), req.body);
    const cfg = await getConfig(db);
    const renews = new Date(Date.now() + (plan === 'monthly' ? 30 : 365) * 864e5).toISOString();
    await applyCredits(
      db,
      u.id,
      { kind: 'subscription', description: `${plan === 'monthly' ? 'Monthly' : 'Annual'} subscription (simulated)`, amountUsd: plan === 'monthly' ? cfg.monthlyPriceUsd : cfg.annualPriceUsd, credits: 0 },
      {
        idempotencyKey: idem(req),
        onApplied: async (trx) => {
          await trx('subscriptions').where({ user_id: u.id, status: 'active' }).update({ status: 'replaced', updated_at: nowIso() });
          await trx('subscriptions').insert({ id: newId('sub'), user_id: u.id, plan, status: 'active', provider: 'simulated', renews_at: renews, created_at: nowIso(), updated_at: nowIso() });
        },
      },
    );
    res.json(await loadProfile(db, u.id));
  });

  r.post('/commerce/cancel', async (req, res) => {
    const u = requireUser(req);
    await db('subscriptions').where({ user_id: u.id, status: 'active' }).update({ status: 'canceled', updated_at: nowIso() });
    res.json(await loadProfile(db, u.id));
  });

  r.post('/commerce/credits', async (req, res) => {
    const u = requireUser(req);
    const { packId } = parse(z.object({ packId: z.string().max(64) }), req.body);
    const pack = (await getConfig(db)).creditPacks.find((p) => p.id === packId);
    if (!pack) throw new HttpError(400, 'Unknown credit pack');
    const total = pack.credits + pack.bonus;
    await applyCredits(db, u.id, { kind: 'credit-pack', description: `${total} credits (simulated)`, amountUsd: pack.priceUsd, credits: total }, { idempotencyKey: idem(req) });
    res.json(await loadProfile(db, u.id));
  });

  r.post('/commerce/unlock-episode', async (req, res) => {
    const u = requireUser(req);
    const { episodeId } = parse(z.object({ episodeId: z.string().max(64) }), req.body);
    const row = await db('episodes').where({ id: episodeId }).first();
    if (!row) throw new HttpError(404, 'Episode not found');
    const ep = fromRow<Episode>('episodes', row);
    if (ep.status === 'placeholder') throw new HttpError(400, 'This episode has not been produced yet.');
    if (decideAccess(ep, u, await getConfig(db)).allowed) return res.json(u);
    // Price comes from the database, never from the client.
    await applyCredits(
      db,
      u.id,
      { kind: 'episode-unlock', description: `Unlocked Ep ${ep.number}: ${ep.title}`, amountUsd: 0, credits: -ep.priceCredits },
      { idempotencyKey: idem(req), onApplied: (trx) => grantEntitlement(trx, u.id, 'episode', ep.id, 'credits') },
    );
    res.json(await loadProfile(db, u.id));
  });

  r.post('/commerce/unlock-season', async (req, res) => {
    const u = requireUser(req);
    const { seriesId } = parse(z.object({ seriesId: z.string().max(64) }), req.body);
    const s = await db('series').where({ id: seriesId }).first();
    if (!s) throw new HttpError(404, 'Series not found');
    if (u.unlockedSeriesIds.includes(seriesId)) return res.json(u);
    await applyCredits(
      db,
      u.id,
      { kind: 'season-unlock', description: `Full season: ${s.title}`, amountUsd: 0, credits: -s.season_price_credits },
      { idempotencyKey: idem(req), onApplied: (trx) => grantEntitlement(trx, u.id, 'series', seriesId, 'credits') },
    );
    res.json(await loadProfile(db, u.id));
  });

  r.post('/commerce/ad-unlock', async (req, res) => {
    const u = requireUser(req);
    const { episodeId } = parse(z.object({ episodeId: z.string().max(64) }), req.body);
    if (!(await getConfig(db)).adSupportedUnlocks) throw new HttpError(400, 'Ad-supported unlocks are disabled.');
    const row = await db('episodes').where({ id: episodeId }).first();
    if (!row || row.status === 'placeholder') throw new HttpError(400, 'Episode unavailable');
    // NOTE: prototype only. Production must verify an ad-network completion callback (server-to-server) first.
    await applyCredits(db, u.id, { kind: 'ad-unlock', description: `Ad-supported unlock: Ep ${row.number}`, amountUsd: 0, credits: 0 }, {
      onApplied: (trx) => grantEntitlement(trx, u.id, 'episode', episodeId, 'ad'),
    });
    res.json(await loadProfile(db, u.id));
  });

  r.post('/commerce/promo', async (req, res) => {
    const u = requireUser(req);
    const { code } = parse(z.object({ code: z.string().trim().toUpperCase().max(32) }), req.body);
    const promo = await db('promo_codes').where({ code, active: true }).first();
    if (!promo) throw new HttpError(400, 'That code is not valid.');
    if (await db('promo_redemptions').where({ user_id: u.id, code }).first()) throw new HttpError(400, 'You already used this code.');
    await applyCredits(db, u.id, { kind: 'promo', description: `Promo ${code}`, amountUsd: 0, credits: promo.credits }, {
      onApplied: async (trx) => {
        await trx('promo_redemptions').insert({ user_id: u.id, code, created_at: nowIso() });
      },
    });
    res.json(await loadProfile(db, u.id));
  });

  r.get('/commerce/transactions', async (req, res) => {
    if (!req.user) return res.json([]);
    const rows = await db('transactions').where({ user_id: req.user.id }).orderBy('created_at', 'desc').limit(200);
    res.json(rows.map((t) => ({ id: t.id, kind: t.kind, description: t.description, amountUsd: Number(t.amount_usd), credits: t.credits, createdAt: t.created_at, simulated: true })));
  });

  // ---------------- analytics + marketing ----------------
  r.post('/events', async (req, res) => {
    const { events } = parse(eventsSchema, req.body);
    if (req.user && !req.user.privacy.analytics) return res.status(202).json({ stored: 0 });
    const rows = events.map((e) => ({ name: e.name, props: e.props ? JSON.stringify(e.props) : null, session_id: e.sessionId, user_id: req.user?.id ?? null, utm: e.utm ? JSON.stringify(e.utm) : null, at: nowIso() }));
    if (rows.length) await db('analytics_events').insert(rows);
    res.status(202).json({ stored: rows.length });
  });

  r.post('/marketing/email', async (req, res) => {
    const b = parse(z.object({ email: z.string().trim().toLowerCase().email().max(255), seriesId: z.string().max(64).optional(), consent: z.literal(true), utm: z.record(z.string(), z.string().max(120)).optional() }), req.body);
    await db('email_captures').insert({ id: newId('eml'), email: b.email, series_id: b.seriesId ?? null, consent: true, utm: b.utm ? JSON.stringify(b.utm) : null, created_at: nowIso() });
    res.status(201).json({ ok: true });
  });

  // ---------------- StudioOS ----------------
  const studio = Router();
  r.use('/studio', studio);

  studio.put('/series/:id', async (req, res) => {
    const u = requireRole(req, 'admin', 'producer');
    const s = parse(seriesSchema, { ...req.body, id: req.params.id });
    s.slug = s.slug || s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const clash = await db('series').where({ slug: s.slug }).whereNot({ id: s.id }).first();
    if (clash) throw new HttpError(409, 'Another series already uses that URL slug.');
    const exists = await db('series').where({ id: s.id }).first();
    const row = { ...toRow('series', s), updated_at: nowIso() };
    if (exists) await db('series').where({ id: s.id }).update(row);
    else {
      await db('series').insert({ ...row, created_at: nowIso() });
      await db('seasons').insert({ id: `${s.id}-s1`, series_id: s.id, number: 1, title: 'Season 1' });
    }
    await audit(db, u.email, exists ? 'series.update' : 'series.create', s.title, req.ip);
    res.json(fromRow('series', (await db('series').where({ id: s.id }).first())!));
  });

  studio.put('/episodes/:id', async (req, res) => {
    const u = requireRole(req, 'admin', 'producer');
    const e = parse(episodeSchema, { ...req.body, id: req.params.id });
    if (!(await db('series').where({ id: e.seriesId }).first())) throw new HttpError(400, 'Unknown series');
    if (e.status === 'published' && !e.videoAssetId && !e.videoUrl) throw new HttpError(400, 'A published episode needs footage.');
    const exists = await db('episodes').where({ id: e.id }).first();
    const row = { ...toRow('episodes', e), updated_at: nowIso() };
    if (exists) {
      // Asset ids are set only by the upload endpoint.
      delete (row as Record<string, unknown>).video_asset_id;
      await db('episodes').where({ id: e.id }).update(row);
    } else await db('episodes').insert({ ...row, video_asset_id: null, created_at: nowIso() });
    await audit(db, u.email, exists ? 'episode.update' : 'episode.create', `${e.seriesId} #${e.number}`, req.ip);
    res.json(fromRow('episodes', (await db('episodes').where({ id: e.id }).first())!));
  });

  studio.delete('/episodes/:id', async (req, res) => {
    const u = requireRole(req, 'admin');
    await db('episodes').where({ id: req.params.id }).delete();
    await audit(db, u.email, 'episode.delete', req.params.id, req.ip);
    res.status(204).end();
  });

  /** Streams a raw video body to disk with size + magic-byte validation. */
  studio.post('/episodes/:id/video', async (req, res) => {
    const u = requireRole(req, 'admin', 'producer');
    const ep = await db('episodes').where({ id: req.params.id }).first();
    if (!ep) throw new HttpError(404, 'Episode not found');
    const mime = (req.get('content-type') ?? '').split(';')[0];
    if (!VIDEO_MAGIC[mime]) throw new HttpError(415, 'Unsupported video type (MP4, WebM or MOV only)');
    const declared = Number(req.get('content-length') ?? 0);
    if (!declared || declared > config.maxVideoBytes) throw new HttpError(413, 'Video too large');
    const filename = (req.get('x-filename') ?? 'upload').replace(/[^A-Za-z0-9._ -]/g, '').slice(0, 120) || 'upload';
    fs.mkdirSync(config.uploadDir, { recursive: true });
    const assetId = newId('vid');
    const key = `${assetId}${mime === 'video/webm' ? '.webm' : mime === 'video/quicktime' ? '.mov' : '.mp4'}`;
    const dest = path.join(config.uploadDir, key);
    const hash = crypto.createHash('sha256');
    let bytes = 0;
    let head = Buffer.alloc(0);
    await new Promise<void>((resolve, reject) => {
      const out = fs.createWriteStream(dest, { flags: 'wx' });
      req.on('data', (chunk: Buffer) => {
        bytes += chunk.length;
        if (head.length < 16) head = Buffer.concat([head, chunk]).subarray(0, 16);
        if (bytes > config.maxVideoBytes) {
          req.destroy();
          out.destroy();
          reject(new HttpError(413, 'Video too large'));
          return;
        }
        hash.update(chunk);
        out.write(chunk);
      });
      req.on('end', () => out.end(resolve));
      req.on('error', reject);
      out.on('error', reject);
    }).catch((e) => {
      fs.rmSync(dest, { force: true });
      throw e;
    });
    if (!VIDEO_MAGIC[mime](head)) {
      fs.rmSync(dest, { force: true });
      throw new HttpError(415, 'File content does not match its video type');
    }
    await db('media_assets').insert({ id: assetId, kind: 'video', filename, mime, bytes, storage: 'local', storage_key: key, sha256: hash.digest('hex'), uploaded_by: u.id, created_at: nowIso() });
    await db('episodes')
      .where({ id: ep.id })
      .update({ video_asset_id: assetId, status: ep.status === 'placeholder' ? 'demo' : ep.status, updated_at: nowIso() });
    await audit(db, u.email, 'episode.video_attach', `${ep.id} <- ${filename}`, req.ip);
    res.json(fromRow('episodes', (await db('episodes').where({ id: ep.id }).first())!));
  });

  studio.put('/episodes/:id/captions', async (req, res) => {
    const u = requireRole(req, 'admin', 'producer');
    const { vtt } = parse(z.object({ vtt: z.string().max(200_000) }), req.body);
    if (!vtt.trimStart().startsWith('WEBVTT')) throw new HttpError(400, 'Captions must be WebVTT');
    const n = await db('episodes').where({ id: req.params.id }).update({ captions_vtt: vtt, updated_at: nowIso() });
    if (!n) throw new HttpError(404, 'Episode not found');
    await audit(db, u.email, 'episode.captions', req.params.id, req.ip);
    res.json(fromRow('episodes', (await db('episodes').where({ id: req.params.id }).first())!));
  });

  // ---------- video service (Bunny Stream) ----------
  studio.get('/video-service', async (req, res) => {
    requireRole(req, 'admin', 'producer');
    const { settings, fromEnvironment } = await loadBunny(db);
    res.json(publicView(settings, fromEnvironment));
  });

  studio.put('/video-service', async (req, res) => {
    const u = requireRole(req, 'admin');
    const b = parse(
      z.object({
        libraryId: z.string().trim().regex(/^\d{1,12}$/, 'Library ID is a number').optional(),
        cdnHostname: z.string().trim().max(253).regex(/^(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}\/?$/i, 'CDN hostname like vz-xxxx.b-cdn.net').optional(),
        apiKey: z.string().trim().max(200).optional(),
        tokenKey: z.string().trim().max(200).optional(),
      }),
      req.body,
    );
    const { fromEnvironment } = await loadBunny(db);
    if (fromEnvironment) throw new HttpError(409, 'Video service is configured by environment variables on the server.');
    const next = await saveBunny(db, b);
    await audit(db, u.email, 'video_service.update', `library ${next.libraryId}`, req.ip);
    res.json(publicView(next, false));
  });

  studio.post('/video-service/test', async (req, res) => {
    requireRole(req, 'admin', 'producer');
    const { settings } = await loadBunny(db);
    if (!bunnyReady(settings)) throw new HttpError(400, 'Enter the library ID, API key and CDN hostname first.');
    const list = await listBunnyVideos(settings);
    const ready = list.items.find((v) => v.status === 4);
    let playback: { checked: boolean; status?: number; ok?: boolean; title?: string } = { checked: false };
    if (ready) {
      try {
        const r = await fetch(signBunnyHls(settings.cdnHostname, ready.guid, settings.tokenKey, 300), { signal: AbortSignal.timeout(10000) });
        playback = { checked: true, status: r.status, ok: r.ok, title: ready.title };
      } catch {
        playback = { checked: true, ok: false, title: ready.title };
      }
    }
    res.json({ ok: true, videoCount: list.totalItems, tokenAuth: !!settings.tokenKey, playback });
  });

  /** Step 1 of an upload: create the Bunny video and hand the browser short-lived TUS credentials. */
  studio.post('/episodes/:id/video/bunny', async (req, res) => {
    const u = requireRole(req, 'admin', 'producer');
    const b = parse(
      z.object({ filename: z.string().max(200), mime: z.enum(['video/mp4', 'video/webm', 'video/quicktime']), size: z.number().int().min(1).max(20 * 1024 ** 3) }),
      req.body,
    );
    const ep = await db('episodes').where({ id: req.params.id }).first();
    if (!ep) throw new HttpError(404, 'Episode not found');
    const { settings } = await loadBunny(db);
    if (!bunnyReady(settings)) throw new HttpError(400, 'Bunny Stream is not set up yet (StudioOS → Settings).');
    const series = await db('series').where({ id: ep.series_id }).first();
    const title = `${series?.title ?? 'Series'} S${String(ep.season).padStart(2, '0')}E${String(ep.number).padStart(2, '0')} — ${ep.title}`;
    const guid = await createBunnyVideo(settings, title);
    const assetId = newId('vid');
    await db('media_assets').insert({
      id: assetId, kind: 'video', filename: b.filename.replace(/[^A-Za-z0-9._ -]/g, '').slice(0, 120) || 'upload', mime: b.mime,
      bytes: b.size, storage: 'bunny', storage_key: guid, sha256: null, uploaded_by: u.id, created_at: nowIso(),
    });
    await audit(db, u.email, 'episode.video_upload_started', `${ep.id} -> bunny ${guid}`, req.ip);
    res.status(201).json({ assetId, endpoint: BUNNY_TUS_ENDPOINT, headers: tusCredentials(settings, guid), metadata: { filetype: b.mime, title } });
  });

  /** Step 2: browser finished the TUS upload; link the asset to the episode. */
  studio.post('/episodes/:id/video/bunny/:assetId/complete', async (req, res) => {
    const u = requireRole(req, 'admin', 'producer');
    const ep = await db('episodes').where({ id: req.params.id }).first();
    const asset = await db('media_assets').where({ id: req.params.assetId, storage: 'bunny' }).first();
    if (!ep || !asset) throw new HttpError(404, 'Episode or upload not found');
    await db('episodes').where({ id: ep.id }).update({ video_asset_id: asset.id, status: ep.status === 'placeholder' ? 'demo' : ep.status, updated_at: nowIso() });
    await audit(db, u.email, 'episode.video_attach', `${ep.id} <- bunny ${asset.storage_key} (${asset.filename})`, req.ip);
    res.json(fromRow('episodes', (await db('episodes').where({ id: ep.id }).first())!));
  });

  // ---------- character reference images (stored on the server, staff-only) ----------
  studio.post('/characters/:id/images', async (req, res) => {
    const u = requireRole(req, 'admin', 'producer');
    const ch = await db(TABLE.characters).where({ id: req.params.id }).first();
    if (!ch) throw new HttpError(404, 'Save the character first, then add images.');
    const mime = (req.get('content-type') ?? '').split(';')[0];
    if (!IMAGE_MAGIC[mime]) throw new HttpError(415, 'Use a JPEG, PNG or WebP image.');
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || !body.length) throw new HttpError(400, 'Empty image.');
    if (body.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'Image is larger than 10 MB.');
    if (!IMAGE_MAGIC[mime](body)) throw new HttpError(415, 'File content does not match its image type.');
    const ids: string[] = JSON.parse(ch.reference_image_asset_ids || '[]');
    if (ids.length >= 50) throw new HttpError(400, 'A character can have at most 50 reference images.');
    const filename = (req.get('x-filename') ?? 'reference').replace(/[^A-Za-z0-9._ -]/g, '').slice(0, 120) || 'reference';
    const madeWith = (req.get('x-made-with') ?? '').replace(/[^A-Za-z0-9 ._()-]/g, '').slice(0, 80);
    const assetId = newId('img');
    const key = `images/${assetId}.${mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'}`;
    fs.mkdirSync(path.join(config.uploadDir, 'images'), { recursive: true });
    fs.writeFileSync(path.join(config.uploadDir, key), body, { flag: 'wx' });
    const now = nowIso();
    await db('media_assets').insert({
      id: assetId, kind: 'image', filename, mime, bytes: body.length, storage: 'local', storage_key: key,
      sha256: crypto.createHash('sha256').update(body).digest('hex'), uploaded_by: u.id, created_at: now,
    });
    await db('asset_rights').insert({
      id: newId('rgt'), subject_type: 'media_asset', subject_id: assetId, source: 'ai-generated', provider: madeWith || null,
      license: 'Pending review', commercial_use_cleared: false,
      provenance_notes: `Uploaded ${now.slice(0, 10)} by ${u.email} as "${filename}"${madeWith ? `, made with ${madeWith}` : ''}. Record the prompt, seed and tool terms before commercial use.`,
      likeness_consent: 'not-applicable', updated_at: now,
    });
    await db(TABLE.characters).where({ id: ch.id }).update({ reference_image_asset_ids: JSON.stringify([...ids, assetId]), updated_at: now });
    await audit(db, u.email, 'character.image_add', `${ch.name} <- ${filename}`, req.ip);
    res.status(201).json({ assetId, referenceImageAssetIds: [...ids, assetId] });
  });

  studio.delete('/characters/:id/images/:assetId', async (req, res) => {
    const u = requireRole(req, 'admin', 'producer');
    const ch = await db(TABLE.characters).where({ id: req.params.id }).first();
    if (!ch) throw new HttpError(404, 'Character not found');
    const ids: string[] = JSON.parse(ch.reference_image_asset_ids || '[]');
    if (!ids.includes(req.params.assetId)) throw new HttpError(404, 'Image not found on this character');
    const next = ids.filter((x) => x !== req.params.assetId);
    await db(TABLE.characters).where({ id: ch.id }).update({ reference_image_asset_ids: JSON.stringify(next), updated_at: nowIso() });
    // The file and its provenance record are kept (audit trail); only the link is removed.
    await audit(db, u.email, 'character.image_remove', `${ch.name} -/-> ${req.params.assetId}`, req.ip);
    res.json({ referenceImageAssetIds: next });
  });

  /** Staff-only image file (session cookie), private cache. */
  studio.get('/media/:assetId/file', async (req, res) => {
    requireRole(req, 'admin', 'producer', 'analyst');
    const asset = await db('media_assets').where({ id: req.params.assetId, kind: 'image', storage: 'local' }).first();
    if (!asset) throw new HttpError(404, 'Image not found');
    const file = path.resolve(config.uploadDir, asset.storage_key);
    if (!file.startsWith(path.resolve(config.uploadDir) + path.sep)) throw new HttpError(400, 'Bad path');
    if (!fs.existsSync(file)) throw new HttpError(404, 'Image file is missing on the server');
    res.set('Cache-Control', 'private, max-age=86400').set('X-Content-Type-Options', 'nosniff').type(asset.mime).sendFile(file);
  });

  studio.get('/media/:assetId/status', async (req, res) => {
    requireRole(req, 'admin', 'producer', 'analyst');
    const asset = await db('media_assets').where({ id: req.params.assetId }).first();
    if (!asset) throw new HttpError(404, 'Media not found');
    if (asset.storage !== 'bunny') return res.json({ provider: 'local', label: 'Ready', ready: true, encodeProgress: 100 });
    const { settings } = await loadBunny(db);
    if (!bunnyReady(settings)) throw new HttpError(400, 'Bunny Stream is not set up.');
    const v = await getBunnyVideo(settings, asset.storage_key);
    res.json({ provider: 'bunny', ...v, ready: v.status === 4, failed: v.status === 5 || v.status === 6 });
  });

  type Res = keyof typeof resourceSchemas;
  const isRes = (x: string): x is Res => x in resourceSchemas;
  const pk = (res: Res) => (res === 'promos' ? 'code' : 'id');

  async function loadResource(res: Res) {
    const rows = await db(TABLE[res]).orderBy(res === 'promos' ? 'code' : 'created_at', res === 'promos' ? 'asc' : 'desc');
    const items = rows.map((row) => fromRow<Record<string, unknown>>(res, row));
    if (res === 'characters') {
      const rights = await db('asset_rights').where({ subject_type: 'character' });
      for (const c of items as unknown as Character[]) {
        const r = rights.find((x) => x.subject_id === c.id);
        c.rights = r
          ? { source: r.source, provider: r.provider ?? undefined, license: r.license, commercialUseCleared: !!r.commercial_use_cleared, provenanceNotes: r.provenance_notes, likenessConsent: r.likeness_consent }
          : { source: 'unknown', license: '', commercialUseCleared: false, provenanceNotes: '', likenessConsent: 'not-applicable' };
      }
    }
    return items;
  }

  studio.get('/:resource', async (req, res, next) => {
    const name = req.params.resource;
    if (!isRes(name)) return next();
    requireRole(req, 'admin', 'producer', 'analyst');
    res.json(await loadResource(name));
  });

  studio.put('/:resource/:id', async (req, res, next) => {
    const name = req.params.resource;
    if (!isRes(name)) return next();
    const u = requireRole(req, 'admin', 'producer');
    const item = parse(resourceSchemas[name] as z.ZodType<Record<string, unknown>>, { ...req.body, [pk(name)]: req.params.id });
    const row = toRow(name, item);
    const exists = await db(TABLE[name]).where({ [pk(name)]: req.params.id }).first();
    const stamp = { updated_at: nowIso() };
    if (exists) await db(TABLE[name]).where({ [pk(name)]: req.params.id }).update({ ...row, ...stamp });
    else await db(TABLE[name]).insert({ ...row, ...stamp, created_at: nowIso() });
    if (name === 'characters') {
      const r = (item as unknown as Character).rights;
      const rr = { source: r.source, provider: r.provider ?? null, license: r.license, commercial_use_cleared: r.commercialUseCleared, provenance_notes: r.provenanceNotes, likeness_consent: r.likenessConsent, updated_at: nowIso() };
      const has = await db('asset_rights').where({ subject_type: 'character', subject_id: req.params.id }).first();
      if (has) await db('asset_rights').where({ id: has.id }).update(rr);
      else await db('asset_rights').insert({ id: newId('rgt'), subject_type: 'character', subject_id: req.params.id, ...rr });
    }
    await audit(db, u.email, `${name}.${exists ? 'update' : 'create'}`, req.params.id, req.ip);
    res.json((await loadResource(name)).find((x) => x[pk(name)] === req.params.id));
  });

  studio.delete('/:resource/:id', async (req, res, next) => {
    const name = req.params.resource;
    if (!isRes(name)) return next();
    const u = requireRole(req, 'admin');
    await db(TABLE[name]).where({ [pk(name)]: req.params.id }).delete();
    if (name === 'characters') await db('asset_rights').where({ subject_type: 'character', subject_id: req.params.id }).delete();
    await audit(db, u.email, `${name}.delete`, req.params.id, req.ip);
    res.status(204).end();
  });

  studio.patch('/config', async (req, res) => {
    const u = requireRole(req, 'admin');
    const patch = parse(configPatch, req.body);
    const next = { ...(await getConfig(db)), ...patch };
    await setConfig(db, next);
    await audit(db, u.email, 'config.update', Object.keys(patch).join(','), req.ip);
    res.json(next);
  });

  studio.get('/audit', async (req, res) => {
    requireRole(req, 'admin', 'analyst');
    const rows = await db('audit_logs').orderBy('at', 'desc').limit(500);
    res.json(rows.map((a) => ({ id: a.id, at: a.at, actor: a.actor, action: a.action, target: a.target })));
  });

  studio.get('/events', async (req, res) => {
    requireRole(req, 'admin', 'analyst');
    const rows = await db('analytics_events').orderBy('id', 'desc').limit(5000);
    res.json(rows.map((e) => ({ name: e.name, props: e.props ? JSON.parse(e.props) : undefined, at: e.at, sessionId: e.session_id, utm: e.utm ? JSON.parse(e.utm) : undefined })));
  });

  return r;
}

