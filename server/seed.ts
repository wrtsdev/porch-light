import type { Knex } from 'knex';
import { DEFAULT_MONETIZATION } from '../shared/monetization.js';
import {
  EP1_SHOTS,
  SEED_CAMPAIGNS,
  SEED_CHARACTERS,
  SEED_EPISODES,
  SEED_EXPENSES,
  SEED_PROMOS,
  SEED_PROMPTS,
  SEED_SERIES,
  SEED_TASKS,
} from '../shared/seed.js';
import type { Role } from '../shared/types.js';
import type { AppConfig } from './config.js';
import { hashPassword } from './auth.js';
import { TABLE, nowIso, toRow } from './model.js';
import { applyCredits, newId, setConfig } from './services.js';

export const DEMO_PASSWORD = 'demo1234';

/** Idempotent: only seeds empty tables, so it is safe to run on every boot. */
export async function seed(db: Knex, config: AppConfig) {
  const now = nowIso();
  if (!(await db('roles').first())) {
    await db('roles').insert([
      { id: 'viewer', description: 'Consumer account' },
      { id: 'admin', description: 'Full StudioOS access, pricing and deletes' },
      { id: 'producer', description: 'Create and edit content, characters, tasks' },
      { id: 'analyst', description: 'Read-only dashboards and audit log' },
    ]);
  }
  if (!(await db('app_config').where({ key: 'monetization' }).first())) await setConfig(db, DEFAULT_MONETIZATION);

  if (!(await db('series').first())) {
    for (const s of SEED_SERIES) await db('series').insert({ ...toRow('series', s), updated_at: now });
    for (const s of SEED_SERIES) await db('seasons').insert({ id: `${s.id}-s1`, series_id: s.id, number: 1, title: 'Season 1' });
    for (const e of SEED_EPISODES) {
      await db('episodes').insert({ ...toRow('episodes', e), season_id: `${e.seriesId}-s${e.season}`, created_at: now, updated_at: now });
    }
    // Episode 1 scene + shot list from PRODUCTION.md
    await db('scenes').insert({ id: 'scn-ctl-1-1-1', episode_id: 'ep-ctl-1-1', number: 1, heading: 'EXT. NEIGHBORHOOD STREET / BODEGA — NIGHT (RAIN)', description: 'The Last Normal Night — 65 s pilot.' });
    await db('shots').insert(
      EP1_SHOTS.map((s, i) => ({ id: `sht-ctl-1-1-${i + 1}`, scene_id: 'scn-ctl-1-1-1', number: i + 1, time_range: s.time, framing: s.shot, action: s.action, audio: s.audio, prompt_id: `prm-ep1-shot-${i + 1}` })),
    );
    for (const c of SEED_CHARACTERS) {
      await db(TABLE.characters).insert({ ...toRow('characters', c), created_at: now, updated_at: now });
      await db('asset_rights').insert({
        id: newId('rgt'), subject_type: 'character', subject_id: c.id, source: c.rights.source, provider: c.rights.provider ?? null,
        license: c.rights.license, commercial_use_cleared: c.rights.commercialUseCleared, provenance_notes: c.rights.provenanceNotes,
        likeness_consent: c.rights.likenessConsent, updated_at: now,
      });
    }
    for (const t of SEED_TASKS) await db(TABLE.tasks).insert({ ...toRow('tasks', t), created_at: now, updated_at: now });
    for (const p of SEED_PROMPTS) await db(TABLE.prompts).insert({ ...toRow('prompts', p), created_at: now });
    for (const x of SEED_EXPENSES) await db(TABLE.expenses).insert({ ...toRow('expenses', x), created_at: now, updated_at: now });
    for (const c of SEED_CAMPAIGNS) await db(TABLE.campaigns).insert({ ...toRow('campaigns', c), created_at: now, updated_at: now });
    for (const p of SEED_PROMOS) await db(TABLE.promos).insert({ ...toRow('promos', p), created_at: now, updated_at: now });
  }

  const accounts: { email: string; password: string; name: string; roles: Role[] }[] = [];
  if (config.seedAdminEmail && config.seedAdminPassword) {
    accounts.push({ email: config.seedAdminEmail, password: config.seedAdminPassword, name: 'Founder', roles: ['viewer', 'admin'] });
  }
  if (config.seedDemoAccounts) {
    accounts.push({ email: 'viewer@demo.porchlight', password: DEMO_PASSWORD, name: 'Demo Viewer', roles: ['viewer'] });
    accounts.push({ email: 'founder@demo.porchlight', password: DEMO_PASSWORD, name: 'Founder (demo)', roles: ['viewer', 'admin'] });
  }
  for (const a of accounts) await ensureUser(db, a.email, a.password, a.name, a.roles);
}

export async function ensureUser(db: Knex, email: string, password: string, name: string, roles: Role[]) {
  const clean = email.trim().toLowerCase();
  const existing = await db('users').where({ email: clean }).first();
  if (existing) return existing.id as string;
  const id = newId('usr');
  const now = nowIso();
  await db('users').insert({
    id,
    email: clean,
    password_hash: await hashPassword(password),
    display_name: name,
    referral_code: id.slice(-6).toUpperCase().replace(/[^A-Z0-9]/g, 'X'),
    notification_prefs: JSON.stringify({ newEpisodes: true, promotions: false, email: true }),
    privacy: JSON.stringify({ analytics: true, personalization: true, marketingEmail: false }),
    created_at: now,
    updated_at: now,
  });
  await db('user_roles').insert(roles.map((r) => ({ user_id: id, role_id: r })));
  await applyCredits(db, id, { kind: 'promo', description: 'Welcome test credits', amountUsd: 0, credits: 100 });
  return id;
}
