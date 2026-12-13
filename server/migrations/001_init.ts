import type { Knex } from 'knex';

/**
 * Initial schema — portable across MySQL 8 / MariaDB (Hostinger) and SQLite
 * (local dev + tests). JSON payloads are stored in TEXT columns and parsed by
 * server/model.ts so the schema works on every engine. See docs/DATA_MODEL.md.
 */
export async function up(knex: Knex) {
  const id = (t: Knex.CreateTableBuilder) => t.string('id', 64).primary();
  const ts = (t: Knex.CreateTableBuilder) => {
    t.string('created_at', 32).notNullable();
    t.string('updated_at', 32).notNullable();
  };

  await knex.schema.createTable('users', (t) => {
    id(t);
    t.string('email', 255).notNullable().unique();
    t.string('password_hash', 255).notNullable();
    t.string('display_name', 80).notNullable();
    t.string('referral_code', 16).notNullable().unique();
    t.string('referred_by', 64).nullable();
    t.text('notification_prefs').notNullable();
    t.text('privacy').notNullable();
    t.string('deletion_requested_at', 32).nullable();
    ts(t);
  });

  await knex.schema.createTable('roles', (t) => {
    t.string('id', 32).primary(); // viewer | admin | producer | analyst
    t.string('description', 255).notNullable();
  });

  await knex.schema.createTable('user_roles', (t) => {
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.string('role_id', 32).notNullable().references('roles.id');
    t.primary(['user_id', 'role_id']);
  });

  await knex.schema.createTable('sessions', (t) => {
    t.string('token_hash', 64).primary();
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.string('expires_at', 32).notNullable();
    t.string('created_at', 32).notNullable();
    t.string('user_agent', 255).nullable();
    t.index(['user_id']);
  });

  await knex.schema.createTable('media_assets', (t) => {
    id(t);
    t.string('kind', 16).notNullable(); // video | image | captions
    t.string('filename', 255).notNullable();
    t.string('mime', 64).notNullable();
    t.bigInteger('bytes').notNullable();
    t.string('storage', 16).notNullable(); // local | object-store | cdn
    t.string('storage_key', 512).notNullable();
    t.string('sha256', 64).nullable();
    t.string('uploaded_by', 64).nullable();
    t.string('created_at', 32).notNullable();
  });

  await knex.schema.createTable('series', (t) => {
    id(t);
    t.string('slug', 120).notNullable().unique();
    t.string('title', 120).notNullable();
    t.string('tagline', 200).notNullable().defaultTo('');
    t.text('synopsis').notNullable();
    t.text('genres').notNullable();
    t.string('content_rating', 16).notNullable();
    t.string('status', 16).notNullable();
    t.boolean('featured').notNullable().defaultTo(false);
    t.boolean('archived').notNullable().defaultTo(false);
    t.text('art').notNullable();
    t.string('cover_asset_id', 64).nullable();
    t.string('trailer_episode_id', 64).nullable();
    t.integer('season_price_credits').notNullable().defaultTo(0);
    t.boolean('provisional').notNullable().defaultTo(true);
    t.integer('trending_score').notNullable().defaultTo(0);
    t.string('released_at', 32).notNullable();
    ts(t);
    t.index(['archived', 'featured']);
  });

  await knex.schema.createTable('seasons', (t) => {
    id(t);
    t.string('series_id', 64).notNullable().references('series.id').onDelete('CASCADE');
    t.integer('number').notNullable();
    t.string('title', 120).nullable();
    t.unique(['series_id', 'number']);
  });

  await knex.schema.createTable('episodes', (t) => {
    id(t);
    t.string('series_id', 64).notNullable().references('series.id').onDelete('CASCADE');
    t.string('season_id', 64).nullable().references('seasons.id').onDelete('SET NULL');
    t.integer('season').notNullable().defaultTo(1);
    t.integer('number').notNullable();
    t.string('title', 120).notNullable();
    t.text('logline').notNullable();
    t.integer('duration_sec').notNullable();
    t.string('status', 16).notNullable(); // published | demo | placeholder
    t.string('stage', 16).notNullable();
    t.string('access', 16).notNullable(); // free | premium
    t.integer('price_credits').notNullable().defaultTo(0);
    t.string('video_asset_id', 64).nullable().references('media_assets.id').onDelete('SET NULL');
    t.string('video_url', 512).nullable();
    t.text('captions_vtt').nullable();
    t.string('thumbnail_asset_id', 64).nullable();
    t.string('publish_at', 32).nullable();
    t.boolean('provisional').notNullable().defaultTo(true);
    ts(t);
    t.index(['series_id', 'season', 'number']);
    t.index(['status']);
  });

  await knex.schema.createTable('scenes', (t) => {
    id(t);
    t.string('episode_id', 64).notNullable().references('episodes.id').onDelete('CASCADE');
    t.integer('number').notNullable();
    t.string('heading', 200).notNullable();
    t.text('description').notNullable();
    t.index(['episode_id']);
  });

  await knex.schema.createTable('shots', (t) => {
    id(t);
    t.string('scene_id', 64).notNullable().references('scenes.id').onDelete('CASCADE');
    t.integer('number').notNullable();
    t.string('time_range', 32).notNullable();
    t.string('framing', 64).notNullable();
    t.text('action').notNullable();
    t.text('audio').notNullable();
    t.string('prompt_id', 64).nullable();
    t.index(['scene_id']);
  });

  await knex.schema.createTable('characters', (t) => {
    id(t);
    t.string('series_id', 64).notNullable().references('series.id').onDelete('CASCADE');
    t.string('name', 120).notNullable();
    t.text('description').notNullable();
    t.text('personality').notNullable();
    t.text('biography').notNullable();
    t.text('wardrobe').notNullable();
    t.text('voice_profile').notNullable();
    t.text('continuity').notNullable();
    t.text('generation_prompt').notNullable();
    t.text('reference_image_asset_ids').notNullable();
    t.boolean('provisional').notNullable().defaultTo(true);
    ts(t);
    t.index(['series_id']);
  });

  await knex.schema.createTable('asset_rights', (t) => {
    id(t);
    t.string('subject_type', 32).notNullable(); // character | media_asset | episode
    t.string('subject_id', 64).notNullable();
    t.string('source', 32).notNullable();
    t.string('provider', 120).nullable();
    t.text('license').notNullable();
    t.boolean('commercial_use_cleared').notNullable().defaultTo(false);
    t.text('provenance_notes').notNullable();
    t.string('likeness_consent', 32).notNullable();
    t.string('updated_at', 32).notNullable();
    t.unique(['subject_type', 'subject_id']);
  });

  await knex.schema.createTable('production_tasks', (t) => {
    id(t);
    t.string('series_id', 64).notNullable().references('series.id').onDelete('CASCADE');
    t.string('episode_id', 64).nullable();
    t.string('title', 200).notNullable();
    t.string('stage', 16).notNullable();
    t.string('assignee', 120).notNullable().defaultTo('');
    t.string('due_date', 32).nullable();
    t.text('notes').notNullable();
    ts(t);
    t.index(['series_id', 'stage']);
  });

  await knex.schema.createTable('generation_prompts', (t) => {
    id(t);
    t.string('series_id', 64).nullable();
    t.string('title', 200).notNullable();
    t.string('kind', 16).notNullable();
    t.string('provider', 32).notNullable();
    t.text('body').notNullable();
    t.text('tags').notNullable();
    ts(t);
  });

  await knex.schema.createTable('production_expenses', (t) => {
    id(t);
    t.string('series_id', 64).notNullable().references('series.id').onDelete('CASCADE');
    t.string('episode_id', 64).nullable();
    t.string('category', 32).notNullable();
    t.string('description', 255).notNullable();
    t.decimal('amount_usd', 12, 2).notNullable();
    t.integer('credits').nullable();
    t.decimal('hours', 8, 2).nullable();
    t.string('date', 32).notNullable();
    t.boolean('sample').notNullable().defaultTo(false);
    ts(t);
    t.index(['series_id']);
  });

  await knex.schema.createTable('subscriptions', (t) => {
    id(t);
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.string('plan', 16).notNullable();
    t.string('status', 16).notNullable();
    t.string('provider', 32).notNullable(); // simulated | stripe | apple | google | revenuecat
    t.string('provider_ref', 255).nullable();
    t.string('renews_at', 32).nullable();
    ts(t);
    t.index(['user_id', 'status']);
  });

  await knex.schema.createTable('transactions', (t) => {
    id(t);
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.string('kind', 32).notNullable();
    t.string('description', 255).notNullable();
    t.decimal('amount_usd', 12, 2).notNullable().defaultTo(0);
    t.integer('credits').notNullable().defaultTo(0);
    t.boolean('simulated').notNullable().defaultTo(true);
    t.string('idempotency_key', 128).nullable().unique();
    t.string('created_at', 32).notNullable();
    t.index(['user_id', 'created_at']);
  });

  await knex.schema.createTable('credit_ledger', (t) => {
    id(t);
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.integer('delta').notNullable();
    t.string('reason', 64).notNullable();
    t.string('transaction_id', 64).nullable();
    t.string('created_at', 32).notNullable();
    t.index(['user_id']);
  });

  await knex.schema.createTable('credit_balances', (t) => {
    t.string('user_id', 64).primary().references('users.id').onDelete('CASCADE');
    t.integer('balance').notNullable().defaultTo(0);
    t.string('updated_at', 32).notNullable();
  });

  await knex.schema.createTable('entitlements', (t) => {
    id(t);
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.string('kind', 16).notNullable(); // episode | series
    t.string('target_id', 64).notNullable();
    t.string('source', 32).notNullable(); // credits | ad | promo | admin
    t.string('created_at', 32).notNullable();
    t.unique(['user_id', 'kind', 'target_id']);
  });

  await knex.schema.createTable('viewing_history', (t) => {
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.string('episode_id', 64).notNullable().references('episodes.id').onDelete('CASCADE');
    t.string('series_id', 64).notNullable();
    t.integer('position_sec').notNullable();
    t.integer('duration_sec').notNullable();
    t.boolean('completed').notNullable().defaultTo(false);
    t.string('updated_at', 32).notNullable();
    t.primary(['user_id', 'episode_id']);
  });

  await knex.schema.createTable('watchlists', (t) => {
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.string('series_id', 64).notNullable().references('series.id').onDelete('CASCADE');
    t.string('created_at', 32).notNullable();
    t.primary(['user_id', 'series_id']);
  });

  await knex.schema.createTable('likes', (t) => {
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.string('episode_id', 64).notNullable().references('episodes.id').onDelete('CASCADE');
    t.string('created_at', 32).notNullable();
    t.primary(['user_id', 'episode_id']);
  });

  await knex.schema.createTable('marketing_campaigns', (t) => {
    id(t);
    t.string('name', 120).notNullable();
    t.string('channel', 64).notNullable();
    t.string('utm_source', 64).notNullable();
    t.string('utm_medium', 64).notNullable();
    t.string('utm_campaign', 64).notNullable();
    t.string('landing_series_id', 64).nullable();
    t.decimal('budget_usd', 12, 2).notNullable().defaultTo(0);
    t.string('status', 16).notNullable();
    ts(t);
  });

  await knex.schema.createTable('promo_codes', (t) => {
    t.string('code', 32).primary();
    t.integer('credits').notNullable();
    t.string('description', 255).notNullable();
    t.boolean('active').notNullable().defaultTo(true);
    ts(t);
  });

  await knex.schema.createTable('promo_redemptions', (t) => {
    t.string('user_id', 64).notNullable().references('users.id').onDelete('CASCADE');
    t.string('code', 32).notNullable().references('promo_codes.code').onDelete('CASCADE');
    t.string('created_at', 32).notNullable();
    t.primary(['user_id', 'code']);
  });

  await knex.schema.createTable('email_captures', (t) => {
    id(t);
    t.string('email', 255).notNullable();
    t.string('series_id', 64).nullable();
    t.boolean('consent').notNullable();
    t.text('utm').nullable();
    t.string('created_at', 32).notNullable();
    t.index(['email']);
  });

  await knex.schema.createTable('analytics_events', (t) => {
    t.increments('id').primary();
    t.string('name', 64).notNullable();
    t.text('props').nullable();
    t.string('session_id', 64).notNullable();
    t.string('user_id', 64).nullable();
    t.text('utm').nullable();
    t.string('at', 32).notNullable();
    t.index(['name', 'at']);
    t.index(['session_id']);
  });

  await knex.schema.createTable('audit_logs', (t) => {
    id(t);
    t.string('actor', 255).notNullable();
    t.string('action', 64).notNullable();
    t.string('target', 255).notNullable();
    t.string('ip', 64).nullable();
    t.string('at', 32).notNullable();
    t.index(['at']);
  });

  await knex.schema.createTable('app_config', (t) => {
    t.string('key', 64).primary();
    t.text('value').notNullable();
    t.string('updated_at', 32).notNullable();
  });
}

export async function down(knex: Knex) {
  for (const t of [
    'app_config', 'audit_logs', 'analytics_events', 'email_captures', 'promo_redemptions', 'promo_codes',
    'marketing_campaigns', 'likes', 'watchlists', 'viewing_history', 'entitlements', 'credit_balances',
    'credit_ledger', 'transactions', 'subscriptions', 'production_expenses', 'generation_prompts',
    'production_tasks', 'asset_rights', 'characters', 'shots', 'scenes', 'episodes', 'seasons', 'series',
    'media_assets', 'sessions', 'user_roles', 'roles', 'users',
  ]) {
    await knex.schema.dropTableIfExists(t);
  }
}
