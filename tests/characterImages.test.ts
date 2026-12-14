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
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(256, 7)]);
let db: Knex;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  const config = { ...loadConfig({ NODE_ENV: 'test', SQLITE_FILE: ':memory:' }), webDir: fs.mkdtempSync(path.join(os.tmpdir(), 'w-')), uploadDir: fs.mkdtempSync(path.join(os.tmpdir(), 'u-')) };
  db = createDb(config);
  await migrate(db);
  await seed(db, config);
  app = createApp(db, config);
});
afterAll(() => db.destroy());

async function login(email: string) {
  const a = request.agent(app);
  await a.post('/api/auth/signin').set(H).send({ email, password: 'demo1234' }).expect(200);
  return a;
}

describe('character reference images on the server', () => {
  it('stores an image, links it to Dottie, records provenance, and serves it to staff only', async () => {
    const admin = await login('founder@demo.porchlight');
    const up = await admin
      .post('/api/studio/characters/chr-ctl-2/images')
      .set({ ...H, 'Content-Type': 'image/png', 'X-Filename': 'Dottie__Bodega_Owner_Character_Sheet.png', 'X-Made-With': 'ChatGPT' })
      .send(PNG);
    expect(up.status).toBe(201);
    const assetId = up.body.assetId;
    expect(up.body.referenceImageAssetIds).toEqual([assetId]);

    const chars = (await admin.get('/api/studio/characters')).body;
    expect(chars.find((c: { id: string }) => c.id === 'chr-ctl-2').referenceImageAssetIds).toEqual([assetId]);

    const rights = await db('asset_rights').where({ subject_type: 'media_asset', subject_id: assetId }).first();
    expect(rights.provider).toBe('ChatGPT');
    expect(rights.provenance_notes).toContain('Dottie__Bodega_Owner_Character_Sheet.png');

    const file = await admin.get(`/api/studio/media/${assetId}/file`);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toContain('image/png');

    expect((await request(app).get(`/api/studio/media/${assetId}/file`)).status).toBe(401);
    const viewer = await login('viewer@demo.porchlight');
    expect((await viewer.get(`/api/studio/media/${assetId}/file`)).status).toBe(403);
    expect((await viewer.post('/api/studio/characters/chr-ctl-2/images').set({ ...H, 'Content-Type': 'image/png' }).send(PNG)).status).toBe(403);

    const removed = await admin.delete(`/api/studio/characters/chr-ctl-2/images/${assetId}`).set(H);
    expect(removed.body.referenceImageAssetIds).toEqual([]);
    expect(await db('media_assets').where({ id: assetId }).first()).toBeTruthy(); // kept for the audit trail
  });

  it('rejects disguised files, wrong types and unknown characters', async () => {
    const admin = await login('founder@demo.porchlight');
    expect((await admin.post('/api/studio/characters/chr-ctl-1/images').set({ ...H, 'Content-Type': 'image/png' }).send(Buffer.from('<svg onload=alert(1)>'))).status).toBe(415);
    expect((await admin.post('/api/studio/characters/chr-ctl-1/images').set({ ...H, 'Content-Type': 'image/svg+xml' }).send(Buffer.from('<svg/>'))).status).toBe(415);
    expect((await admin.post('/api/studio/characters/nope/images').set({ ...H, 'Content-Type': 'image/png' }).send(PNG)).status).toBe(404);
  });
});
