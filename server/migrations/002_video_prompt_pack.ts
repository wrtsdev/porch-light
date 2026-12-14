import type { Knex } from 'knex';
import { VIDEO_PROMPT_PACK } from '../../shared/seed.js';
import { toRow } from '../model.js';

/** Adds the 2026-12-13 video prompt pack to databases seeded before it existed. */
export async function up(knex: Knex) {
  if (!(await knex('series').where({ id: 'ser-chasing-the-light' }).first())) return; // fresh DB: seed() adds them
  const now = new Date().toISOString();
  for (const p of VIDEO_PROMPT_PACK) {
    if (!(await knex('generation_prompts').where({ id: p.id }).first())) {
      await knex('generation_prompts').insert({ ...toRow('prompts', p), created_at: now });
    }
  }
}

export async function down(knex: Knex) {
  await knex('generation_prompts').whereIn('id', VIDEO_PROMPT_PACK.map((p) => p.id)).delete();
}
