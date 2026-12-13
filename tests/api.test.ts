// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Knex } from 'knex';
import { loadConfig } from '../server/config';
import { createDb, migrate } from '../server/db';
import { seed } from '../server/seed';
import { createApp } from '../server/app';

const H = { 'X-Requested-With': 'porchlight' };
let db: Knex;
let app: ReturnType<typeof createApp>;
const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-up-'));
const webDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-web-'));

async function login(email: string, password = 'demo1234') {
  const agent = request.agent(app);
  const r = await agent.post('/api/auth/signin').set(H).send({ email, password });
  expect(r.status).toBe(200);
  return agent;
}

beforeAll(async () => {
  fs.writeFileSync(
    path.join(webDir, 'index.html'),
    '<!doctype html><html><head><meta name="description" content="x" /><meta property="og:title" content="Porch Light" /><title>Porch Light</title><!--SEO--></head><body></body></html>',
  );
  const config = { ...loadConfig({ NODE_ENV: 'test', SQLITE_FILE: ':memory:' }), uploadDir, webDir };
  db = createDb(config);
  await migrate(db);
  await seed(db, config);
  app = createApp(db, config);
});
afterAll(async () => {
  await db.destroy();
});

describe('catalog + playback entitlements', () => {
  it('health check', async () => {
    expect((await request(app).get('/api/health')).body.ok).toBe(true);
  });

  it('lists Chasing the Light with 40 episodes and hides media details from the public', async () => {
    const s = await request(app).get('/api/series');
    expect(s.body.map((x: { slug: string }) => x.slug)).toEqual(['chasing-the-light']);
    const e = await request(app).get('/api/episodes?seriesId=ser-chasing-the-light');
    expect(e.body).toHaveLength(40);
    expect(e.body[0].title).toBe('The Last Normal Night');
    expect(e.body[0].captionsVtt).toBe('present');
    expect(e.body.filter((x: { status: string }) => x.status === 'placeholder')).toHaveLength(35);
  });

  it('serves free episode 1 via a signed media URL, with range support', async () => {
    const p = await request(app).get('/api/episodes/ep-ctl-1-1/playback');
    expect(p.body).toMatchObject({ allowed: true, reason: 'free' });
    expect(p.body.src).toMatch(/^\/api\/media\//);
    const media = await request(app).get(p.body.src).set('Range', 'bytes=0-99');
    expect(media.status).toBe(206);
    expect(media.headers['content-type']).toContain('video/mp4');
    expect((await request(app).get('/api/media/forged.token')).status).toBe(403);
  });

  it('locks premium episode 4 and refuses placeholder episode 6', async () => {
    expect((await request(app).get('/api/episodes/ep-ctl-1-4/playback')).body).toMatchObject({ allowed: false, reason: 'locked', priceCredits: 20 });
    expect((await request(app).get('/api/episodes/ep-ctl-1-6/playback')).body).toMatchObject({ allowed: false, reason: 'not-available' });
  });
});

describe('accounts, credits and simulated purchases', () => {
  it('rejects state changes without the CSRF header', async () => {
    const r = await request(app).post('/api/auth/signin').send({ email: 'x@y.z', password: 'nope' });
    expect(r.status).toBe(403);
  });

  it('rejects bad credentials and invalid sign-ups', async () => {
    expect((await request(app).post('/api/auth/signin').set(H).send({ email: 'viewer@demo.porchlight', password: 'wrong' })).status).toBe(401);
    expect((await request(app).post('/api/auth/signup').set(H).send({ email: 'bad', password: 'short', displayName: '' })).status).toBe(400);
  });

  it('signs up, unlocks an episode with credits (server price), and is idempotent', async () => {
    const agent = request.agent(app);
    const s = await agent.post('/api/auth/signup').set(H).send({ email: 'new@viewer.test', password: 'longenough', displayName: 'New' });
    expect(s.status).toBe(201);
    expect(s.body.creditBalance).toBe(100);
    expect(s.body.passwordHash).toBeUndefined();

    const key = { ...H, 'Idempotency-Key': 'test-key-unlock-0001' };
    const u1 = await agent.post('/api/commerce/unlock-episode').set(key).send({ episodeId: 'ep-ctl-1-4', priceCredits: 0 });
    expect(u1.body.creditBalance).toBe(80);
    const u2 = await agent.post('/api/commerce/unlock-episode').set(key).send({ episodeId: 'ep-ctl-1-5' });
    expect(u2.body.creditBalance).toBe(80); // duplicate key: no second charge
    expect((await agent.get('/api/episodes/ep-ctl-1-4/playback')).body.allowed).toBe(true);

    const tx = await agent.get('/api/commerce/transactions');
    expect(tx.body.some((t: { kind: string; credits: number }) => t.kind === 'episode-unlock' && t.credits === -20)).toBe(true);
  });

  it('refuses unlocks when credits are insufficient (402) and refuses placeholders', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/signup').set(H).send({ email: 'poor@viewer.test', password: 'longenough', displayName: 'Poor' });
    expect((await agent.post('/api/commerce/unlock-season').set(H).send({ seriesId: 'ser-chasing-the-light' })).status).toBe(402);
    expect((await agent.post('/api/commerce/unlock-episode').set(H).send({ episodeId: 'ep-ctl-1-9' })).status).toBe(400);
  });

  it('subscription unlocks all produced premium episodes; cancel removes access', async () => {
    const agent = await login('viewer@demo.porchlight');
    const sub = await agent.post('/api/commerce/subscribe').set(H).send({ plan: 'monthly' });
    expect(sub.body.subscription).toMatchObject({ plan: 'monthly', status: 'active' });
    expect((await agent.get('/api/episodes/ep-ctl-1-5/playback')).body.reason).toBe('subscription');
    await agent.post('/api/commerce/cancel').set(H).send({});
    expect((await agent.get('/api/episodes/ep-ctl-1-5/playback')).body.allowed).toBe(false);
  });

  it('promo codes apply once', async () => {
    const agent = await login('viewer@demo.porchlight');
    const before = (await agent.get('/api/auth/session')).body.creditBalance;
    expect((await agent.post('/api/commerce/promo').set(H).send({ code: 'porchlight' })).body.creditBalance).toBe(before + 100);
    expect((await agent.post('/api/commerce/promo').set(H).send({ code: 'PORCHLIGHT' })).status).toBe(400);
  });

  it('referral codes reward both accounts', async () => {
    const ref = (await (await login('founder@demo.porchlight')).get('/api/auth/session')).body.referralCode;
    const agent = request.agent(app);
    const r = await agent.post('/api/auth/signup').set(H).send({ email: 'friend@viewer.test', password: 'longenough', displayName: 'Friend', referralCode: ref });
    expect(r.body.creditBalance).toBe(160);
  });
});

describe('viewer state', () => {
  it('saves and resumes progress; maintains watchlist and likes', async () => {
    const agent = await login('viewer@demo.porchlight');
    await agent.put('/api/me/progress').set(H).send({ episodeId: 'ep-ctl-1-1', seriesId: 'ser-chasing-the-light', positionSec: 7, durationSec: 10, completed: false }).expect(204);
    await agent.put('/api/me/progress').set(H).send({ episodeId: 'ep-ctl-1-1', seriesId: 'ser-chasing-the-light', positionSec: 9, durationSec: 10, completed: false }).expect(204);
    const p = await agent.get('/api/me/progress');
    expect(p.body).toHaveLength(1);
    expect(p.body[0].positionSec).toBe(9);

    expect((await agent.post('/api/me/watchlist/toggle').set(H).send({ seriesId: 'ser-chasing-the-light' })).body).toEqual(['ser-chasing-the-light']);
    expect((await agent.post('/api/me/watchlist/toggle').set(H).send({ seriesId: 'ser-chasing-the-light' })).body).toEqual([]);
    expect((await agent.post('/api/me/likes/toggle').set(H).send({ episodeId: 'ep-ctl-1-2' })).body).toEqual(['ep-ctl-1-2']);
  });

  it('requires sign-in for personal writes', async () => {
    expect((await request(app).post('/api/me/watchlist/toggle').set(H).send({ seriesId: 'ser-chasing-the-light' })).status).toBe(401);
  });

  it('stores analytics events and honours analytics opt-out', async () => {
    const ev = { events: [{ name: 'episode_start', props: { number: 1 }, at: new Date().toISOString(), sessionId: 's-test', utm: { utm_source: 'tiktok' } }] };
    expect((await request(app).post('/api/events').set(H).send(ev)).body.stored).toBe(1);
    const agent = await login('viewer@demo.porchlight');
    await agent.patch('/api/me').set(H).send({ privacy: { analytics: false, personalization: true, marketingEmail: false } });
    expect((await agent.post('/api/events').set(H).send(ev)).body.stored).toBe(0);
    expect((await request(app).post('/api/events').set(H).send({ events: [{ name: 'Bad Name!', at: 'x', sessionId: 's' }] })).status).toBe(400);
  });
});

describe('StudioOS role-based access', () => {
  it('blocks viewers and anonymous users', async () => {
    expect((await request(app).get('/api/studio/tasks')).status).toBe(401);
    const viewer = await login('viewer@demo.porchlight');
    expect((await viewer.get('/api/studio/tasks')).status).toBe(403);
    expect((await viewer.put('/api/studio/series/ser-x').set(H).send({})).status).toBe(403);
  });

  it('admin creates and manages a series and episode, with audit log', async () => {
    const admin = await login('founder@demo.porchlight');
    const series = {
      id: 'ser-test', slug: '', title: 'Test Series', tagline: 't', synopsis: 's', genres: ['Mystery'], contentRating: 'TV-14', status: 'placeholder',
      featured: false, archived: false, art: { from: '#000000', to: '#111111', glow: '#f5b544', motif: 'lamp' }, seasonPriceCredits: 100,
      provisional: true, createdAt: new Date().toISOString(), trendingScore: 1, releasedAt: '2027-01-01',
    };
    const s = await admin.put('/api/studio/series/ser-test').set(H).send(series);
    expect(s.status).toBe(200);
    expect(s.body.slug).toBe('test-series');
    expect((await admin.put('/api/studio/series/ser-other').set(H).send({ ...series, id: 'ser-other', slug: 'test-series' })).status).toBe(409);
    await admin.put('/api/studio/series/ser-test').set(H).send({ ...series, slug: 'test-series', archived: true }).expect(200);
    expect((await request(app).get('/api/series')).body.some((x: { id: string }) => x.id === 'ser-test')).toBe(false);

    const ep = { id: 'ep-test-1', seriesId: 'ser-test', season: 1, number: 1, title: 'Pilot', logline: '', durationSec: 60, status: 'placeholder', stage: 'concept', access: 'free', priceCredits: 0, provisional: true };
    expect((await admin.put('/api/studio/episodes/ep-test-1').set(H).send(ep)).status).toBe(200);
    expect((await admin.put('/api/studio/episodes/ep-test-1').set(H).send({ ...ep, status: 'published' })).status).toBe(400);

    const audit = await admin.get('/api/studio/audit');
    expect(audit.body.map((a: { action: string }) => a.action)).toEqual(expect.arrayContaining(['series.create', 'episode.create']));
  });

  it('associates video footage with an episode (validated upload) and plays it', async () => {
    const admin = await login('founder@demo.porchlight');
    const mp4 = fs.readFileSync(path.join(process.cwd(), 'src/assets/demo-ctl.mp4'));
    const up = await admin.post('/api/studio/episodes/ep-test-1/video').set({ ...H, 'Content-Type': 'video/mp4', 'X-Filename': 'pilot.mp4' }).send(mp4);
    expect(up.status).toBe(200);
    expect(up.body.status).toBe('demo');
    const p = await admin.get('/api/episodes/ep-test-1/playback');
    expect(p.body.allowed).toBe(true);
    expect((await admin.get(p.body.src)).status).toBe(200);

    const fake = await admin.post('/api/studio/episodes/ep-test-1/video').set({ ...H, 'Content-Type': 'video/mp4' }).send(Buffer.from('<?php echo 1; ?> not a video at all'));
    expect(fake.status).toBe(415);
    const wrongType = await admin.post('/api/studio/episodes/ep-test-1/video').set({ ...H, 'Content-Type': 'text/html' }).send(Buffer.from('<html>'));
    expect(wrongType.status).toBe(415);
  });

  it('manages characters (with rights) and production tasks; only admins delete', async () => {
    const admin = await login('founder@demo.porchlight');
    const chars = await admin.get('/api/studio/characters');
    expect(chars.body.map((c: { name: string }) => c.name)).toEqual(expect.arrayContaining(['Mara Kline', 'Dottie', 'Eli', 'June']));
    const mara = chars.body.find((c: { name: string }) => c.name === 'Mara Kline');
    const saved = await admin.put(`/api/studio/characters/${mara.id}`).set(H).send({ ...mara, rights: { ...mara.rights, commercialUseCleared: true } });
    expect(saved.body.rights.commercialUseCleared).toBe(true);

    const task = { id: 'tsk-test', seriesId: 'ser-chasing-the-light', episodeId: null, title: 'Test task', stage: 'concept', assignee: 'QA', dueDate: null, notes: '' };
    await admin.put('/api/studio/tasks/tsk-test').set(H).send(task).expect(200);
    const moved = await admin.put('/api/studio/tasks/tsk-test').set(H).send({ ...task, stage: 'review' });
    expect(moved.body.stage).toBe('review');
    await admin.delete('/api/studio/tasks/tsk-test').set(H).expect(204);
    expect((await admin.put('/api/studio/tasks/tsk-bad').set(H).send({ ...task, id: 'x', stage: 'nonsense' })).status).toBe(400);
  });

  it('admin-only pricing config', async () => {
    const admin = await login('founder@demo.porchlight');
    expect((await admin.patch('/api/studio/config').set(H).send({ freeEpisodesPerSeries: 4 })).body.freeEpisodesPerSeries).toBe(4);
    expect((await request(app).get('/api/episodes/ep-ctl-1-4/playback')).body.allowed).toBe(true);
    await admin.patch('/api/studio/config').set(H).send({ freeEpisodesPerSeries: 3 });
  });
});

describe('web delivery', () => {
  it('injects SEO metadata + JSON-LD on series pages and sets security headers', async () => {
    const r = await request(app).get('/series/chasing-the-light');
    expect(r.status).toBe(200);
    expect(r.text).toContain('<title>Chasing the Light — Porch Light Original</title>');
    expect(r.text).toContain('"@type":"TVSeries"');
    expect(r.headers['content-security-policy']).toContain("default-src 'self'");
    expect(r.headers['x-powered-by']).toBeUndefined();
  });
});
