import fs from 'node:fs';
import path from 'node:path';
import knexFactory, { type Knex } from 'knex';
import type { AppConfig } from './config.js';
import * as m001 from './migrations/001_init.js';
import * as m002 from './migrations/002_video_prompt_pack.js';

/** Migrations are imported (not globbed) so they work from both tsx and compiled JS. */
const MIGRATIONS: Record<string, { up: (k: Knex) => Promise<void>; down: (k: Knex) => Promise<void> }> = {
  '001_init': m001,
  '002_video_prompt_pack': m002,
};

const migrationSource: Knex.MigrationSource<string> = {
  getMigrations: async () => Object.keys(MIGRATIONS).sort(),
  getMigrationName: (name) => name,
  getMigration: async (name) => MIGRATIONS[name],
};

export function createDb(config: AppConfig): Knex {
  if (config.db.client === 'better-sqlite3') {
    if (config.db.filename !== ':memory:') fs.mkdirSync(path.dirname(config.db.filename), { recursive: true });
    return knexFactory({
      client: 'better-sqlite3',
      connection: { filename: config.db.filename },
      useNullAsDefault: true,
      pool: {
        // A single connection: required for :memory: and avoids SQLITE_BUSY in dev.
        min: 1,
        max: 1,
        afterCreate: (conn: { pragma: (s: string) => void }, done: (err: Error | null, conn: unknown) => void) => {
          conn.pragma('foreign_keys = ON');
          done(null, conn);
        },
      },
    });
  }
  return knexFactory({
    client: 'mysql2',
    connection: { host: config.db.host, port: config.db.port, user: config.db.user, password: config.db.password, database: config.db.database, charset: 'utf8mb4', timezone: 'Z' },
    pool: { min: 0, max: 8 },
  });
}

export async function migrate(db: Knex) {
  const [, applied] = await db.migrate.latest({ migrationSource });
  return applied as string[];
}
