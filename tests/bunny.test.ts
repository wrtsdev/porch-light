// @vitest-environment node
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Knex } from 'knex';
import { loadConfig } from '../server/config';
import { createDb, migrate } from '../server/db';
import { seed } from '../server/seed';
import { createApp } from '../server/app';
import { signBunnyHls, tusCredentials } from '../server/videoService';

const H = { 'X-Requested-With': 'porchlight' };
const GUID = '3f1c2b9a-0000-4000-8000-1234567890ab';
const SETTINGS = { libraryId: '123456', cdnHostname: 'vz-test-123.b-cdn.net', apiKey: 'test-api-key-not-real', tokenKey: 'test-token-key-not-real' };

describe('Bunny signing', () => {
  it('signs TUS uploads as sha256(library + apiKey + expire + videoId), hex', () => {
    const c = tusCredentials(SETTINGS, GUID);
    const expect256 = crypto.createHash('sha256').update(`${SETTINGS.libraryId}${SETTINGS.apiKey}${c.AuthorizationExpire}${GUID}`).digest('hex');
    expect(c).toMatchObject({ AuthorizationSignature: expect256, VideoId: GUID, LibraryId: '123456' });
    expect(Number(c.AuthorizationExpire)).toBeGreaterThan(Date.now() / 1000 + 3600);
  });

  it('builds a path-based HS256 directory token for HLS', () => {
    const now = 1_800_000_000_000;
    const url = signBunnyHls(SETTINGS.cdnHostname, GUID, SETTINGS.tokenKey, 3600, now);
    const expires = 1_800_003_600;
    const mac = crypto.createHmac('sha256', SETTINGS.tokenKey).update(`/${GUID}/${expires}token_path=/${GUID}/`).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(url).toBe(`https://vz-test-123.b-cdn.net/bcdn_token=HS256-${mac}&expires=${expires}&token_path=%2F${GUID}%2F/${GUID}/playlist.m3u8`);
  });

  it('returns a plain playlist URL when token auth is off', () => {
    expect(signBunnyHls('vz-x.b-cdn.net', GUID, '')).toBe(`https://vz-x.b-cdn.net/${GUID}/playlist.m3u8`);
  });
});

describe('Bunny Stream API flow (Bunny mocked)', () => {
  let db: Knex;
  let app: ReturnType<typeof createApp>;
  const calls: { url: string; init?: RequestInit }[] = [];

  beforeAll(async () => {
    const webDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pl-web-'));
    const config = { ...loadConfig({ NODE_ENV: 'test', SQLITE_FILE: ':memory:' }), webDir, uploadDir: fs.mkdtempSync(path.join(os.tmpdir(), 'pl-up-')) };
    db = createDb(config);
    await migrate(db);
    await seed(db, config);
    app = createApp(db, config);
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      const u = String(url);
      if (u.endsWith('/library/123456/videos') && init?.method === 'POST') return Response.json({ guid: GUID });
      if (u.includes(`/library/123456/videos/${GUID}`)) return Response.json({ status: 3, encodeProgress: 42, length: 65 });
      if (u.includes('/library/123456/videos?')) return Response.json({ totalItems: 1, items: [{ guid: GUID, status: 4, title: 'CTL S01E01' }] });
      if (u.includes('b-cdn.net/bcdn_token=')) return new Response('#EXTM3U', { status: 200 });
      return new Response('nope', { status: 404 });
    });
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await db.destroy();
  });

  async function admin() {
    const a = request.agent(app);
    await a.post('/api/auth/signin').set(H).send({ email: 'founder@demo.porchlight', password: 'demo1234' }).expect(200);
    return a;
  }

  it('only admins configure it, and keys never come back', async () => {
    const viewer = request.agent(app);
    await viewer.post('/api/auth/signin').set(H).send({ email: 'viewer@demo.porchlight', password: 'demo1234' }).expect(200);
    expect((await viewer.put('/api/studio/video-service').set(H).send(SETTINGS)).status).toBe(403);

    const a = await admin();
    expect((await a.get('/api/studio/video-service')).body.provider).toBe('local');
    expect((await a.put('/api/studio/video-service').set(H).send({ ...SETTINGS, libraryId: 'abc' })).status).toBe(400);
    const saved = await a.put('/api/studio/video-service').set(H).send({ ...SETTINGS, cdnHostname: 'https://vz-test-123.b-cdn.net/' });
    expect(saved.body).toEqual({ provider: 'bunny', libraryId: '123456', cdnHostname: 'vz-test-123.b-cdn.net', hasApiKey: true, tokenAuth: true, fromEnvironment: false });
    expect(JSON.stringify(saved.body)).not.toContain('test-api-key');
    // blank keeps the saved key
    const again = await a.put('/api/studio/video-service').set(H).send({ libraryId: '123456', apiKey: '' });
    expect(again.body.hasApiKey).toBe(true);
  });

  it('test connection reports library and streaming check', async () => {
    const a = await admin();
    const r = await a.post('/api/studio/video-service/test').set(H).send({});
    expect(r.body).toMatchObject({ ok: true, videoCount: 1, tokenAuth: true, playback: { checked: true, ok: true, status: 200 } });
  });

  it('upload: creates video, signs TUS creds, links episode, streams signed HLS', async () => {
    const a = await admin();
    const start = await a.post('/api/studio/episodes/ep-ctl-1-1/video/bunny').set(H).send({ filename: 'CTL_S01E01_master_v1.mp4', mime: 'video/mp4', size: 80_000_000 });
    expect(start.status).toBe(201);
    expect(start.body.endpoint).toBe('https://video.bunnycdn.com/tusupload');
    expect(start.body.headers.VideoId).toBe(GUID);
    expect(JSON.stringify(start.body)).not.toContain('test-api-key');
    const create = calls.find((c) => c.init?.method === 'POST');
    expect((create!.init!.headers as Record<string, string>).AccessKey).toBe(SETTINGS.apiKey);
    expect(JSON.parse(String(create!.init!.body)).title).toContain('S01E01 — The Last Normal Night');

    const done = await a.post(`/api/studio/episodes/ep-ctl-1-1/video/bunny/${start.body.assetId}/complete`).set(H).send({});
    expect(done.status).toBe(200);
    const status = await a.get(`/api/studio/media/${start.body.assetId}/status`);
    expect(status.body).toMatchObject({ provider: 'bunny', label: 'Encoding', encodeProgress: 42, ready: false });

    // Free episode: anonymous viewers get a signed, expiring HLS URL
    const p = await request(app).get('/api/episodes/ep-ctl-1-1/playback');
    expect(p.body.allowed).toBe(true);
    expect(p.body.src).toMatch(new RegExp(`^https://vz-test-123\\.b-cdn\\.net/bcdn_token=HS256-[A-Za-z0-9_-]+&expires=\\d+&token_path=%2F${GUID}%2F/${GUID}/playlist\\.m3u8$`));
  });

  it('premium episodes still require entitlement before any Bunny URL is issued', async () => {
    const a = await admin();
    const start = await a.post('/api/studio/episodes/ep-ctl-1-4/video/bunny').set(H).send({ filename: 'e4.mp4', mime: 'video/mp4', size: 1000 });
    await a.post(`/api/studio/episodes/ep-ctl-1-4/video/bunny/${start.body.assetId}/complete`).set(H).send({});
    const p = await request(app).get('/api/episodes/ep-ctl-1-4/playback');
    expect(p.body).toMatchObject({ allowed: false, reason: 'locked' });
    expect(p.body.src).toBeUndefined();
  });

  it('rejects unsupported upload types', async () => {
    const a = await admin();
    expect((await a.post('/api/studio/episodes/ep-ctl-1-2/video/bunny').set(H).send({ filename: 'x.exe', mime: 'application/x-msdownload', size: 10 })).status).toBe(400);
  });

  it('migration 002 put the prompt pack in the library', async () => {
    const a = await admin();
    const ids = (await a.get('/api/studio/prompts')).body.map((p: { id: string }) => p.id);
    expect(ids).toEqual(expect.arrayContaining(['prm-pack-chatgpt-stills', 'prm-pack-i2v-template', 'prm-pack-delivery-spec']));
  });
});
