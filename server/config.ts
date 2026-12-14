import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** All configuration comes from environment variables (see .env.example). */
export interface AppConfig {
  env: 'development' | 'test' | 'production';
  port: number;
  db:
    | { client: 'mysql2'; host: string; port: number; user: string; password: string; database: string }
    | { client: 'better-sqlite3'; filename: string };
  sessionSecret: string;
  cookieSecure: boolean;
  uploadDir: string;
  webDir: string;
  publicOrigin: string;
  /** "user:password" — when set, the whole site sits behind HTTP Basic auth (private staging). */
  stagingBasicAuth: string | null;
  seedAdminEmail: string | null;
  seedAdminPassword: string | null;
  seedDemoAccounts: boolean;
  maxVideoBytes: number;
}

/** Project root (folder holding package.json), found from this file so the working directory doesn't matter. */
function findRoot() {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    if (fs.existsSync(path.join(dir, 'package.json'))) return dir;
    dir = path.dirname(dir);
  }
  return process.cwd();
}
export const ROOT = findRoot();

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const mode = (env.NODE_ENV as AppConfig['env']) ?? 'development';
  const secret = env.SESSION_SECRET ?? (mode === 'production' ? '' : 'dev-only-insecure-secret-change-me');
  if (mode === 'production' && secret.length < 32) {
    throw new Error('SESSION_SECRET must be set to at least 32 random characters in production.');
  }
  const dbClient = env.DB_CLIENT === 'sqlite' || (!env.DB_HOST && mode !== 'production') ? 'better-sqlite3' : 'mysql2';
  return {
    env: mode,
    port: Number(env.PORT ?? 3000),
    db:
      dbClient === 'mysql2'
        ? {
            client: 'mysql2',
            // On Hostinger, the app must connect to 127.0.0.1 (not the srvNNNN.hstgr.io remote host).
            host: !env.DB_HOST || env.DB_HOST === 'localhost' ? '127.0.0.1' : env.DB_HOST,
            port: Number(env.DB_PORT ?? 3306),
            user: env.DB_USER ?? '',
            password: env.DB_PASSWORD ?? '',
            database: env.DB_NAME ?? '',
          }
        : { client: 'better-sqlite3', filename: env.SQLITE_FILE ?? (mode === 'test' ? ':memory:' : path.join(ROOT, 'data', 'dev.sqlite')) },
    sessionSecret: secret,
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : mode === 'production',
    uploadDir: env.UPLOAD_DIR ?? path.join(ROOT, 'data', 'uploads'),
    webDir: env.WEB_DIR ?? path.join(ROOT, 'dist'),
    publicOrigin: env.PUBLIC_ORIGIN ?? 'http://localhost:3000',
    stagingBasicAuth: env.STAGING_BASIC_AUTH || null,
    seedAdminEmail: env.SEED_ADMIN_EMAIL || null,
    seedAdminPassword: env.SEED_ADMIN_PASSWORD || null,
    seedDemoAccounts: env.SEED_DEMO_ACCOUNTS ? env.SEED_DEMO_ACCOUNTS === 'true' : mode !== 'production',
    maxVideoBytes: Number(env.MAX_VIDEO_MB ?? 500) * 1024 * 1024,
  };
}
