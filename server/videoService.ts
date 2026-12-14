import crypto from 'node:crypto';
import type { Knex } from 'knex';
import { nowIso } from './model.js';
import { HttpError } from './services.js';

/**
 * Bunny Stream adapter (video storage, encoding, adaptive HLS, CDN).
 * Docs: https://bunny.net/docs/stream/tus-resumable-uploads.md
 *       https://bunny.net/docs/cdn/security/token-authentication/advanced.md
 *
 * Settings come from environment variables when set (BUNNY_LIBRARY_ID,
 * BUNNY_API_KEY, BUNNY_CDN_HOSTNAME, BUNNY_TOKEN_KEY), otherwise from the
 * `video_service` row in app_config, which admins edit in StudioOS → Settings.
 * The API key and token key are never returned to any client.
 */

export interface BunnySettings {
  libraryId: string;
  apiKey: string;
  cdnHostname: string; // e.g. vz-abc123-456.b-cdn.net
  tokenKey: string; // Pull-zone token authentication key ('' = token auth off)
}

export interface PublicVideoService {
  provider: 'bunny' | 'local';
  libraryId: string;
  cdnHostname: string;
  hasApiKey: boolean;
  tokenAuth: boolean;
  fromEnvironment: boolean;
}

const API = 'https://video.bunnycdn.com';
export const BUNNY_TUS_ENDPOINT = `${API}/tusupload`;

export const BUNNY_STATUS: Record<number, string> = {
  0: 'Created',
  1: 'Uploaded',
  2: 'Processing',
  3: 'Encoding',
  4: 'Ready',
  5: 'Error',
  6: 'Upload failed',
};

function fromEnv(env: NodeJS.ProcessEnv): Partial<BunnySettings> {
  return {
    libraryId: env.BUNNY_LIBRARY_ID ?? '',
    apiKey: env.BUNNY_API_KEY ?? '',
    cdnHostname: env.BUNNY_CDN_HOSTNAME ?? '',
    tokenKey: env.BUNNY_TOKEN_KEY ?? '',
  };
}

export async function loadBunny(db: Knex, env: NodeJS.ProcessEnv = process.env): Promise<{ settings: BunnySettings; fromEnvironment: boolean }> {
  const e = fromEnv(env);
  if (e.libraryId && e.apiKey && e.cdnHostname) return { settings: e as BunnySettings, fromEnvironment: true };
  const row = await db('app_config').where({ key: 'video_service' }).first();
  const stored = row ? (JSON.parse(row.value) as Partial<BunnySettings>) : {};
  return {
    settings: { libraryId: stored.libraryId ?? '', apiKey: stored.apiKey ?? '', cdnHostname: stored.cdnHostname ?? '', tokenKey: stored.tokenKey ?? '' },
    fromEnvironment: false,
  };
}

export const bunnyReady = (s: BunnySettings) => !!(s.libraryId && s.apiKey && s.cdnHostname);

export function publicView(s: BunnySettings, fromEnvironment: boolean): PublicVideoService {
  return {
    provider: bunnyReady(s) ? 'bunny' : 'local',
    libraryId: s.libraryId,
    cdnHostname: s.cdnHostname,
    hasApiKey: !!s.apiKey,
    tokenAuth: !!s.tokenKey,
    fromEnvironment,
  };
}

/** Admin update. Blank secret fields keep the stored value; "-" clears one. */
export async function saveBunny(db: Knex, patch: Partial<BunnySettings>) {
  const { settings } = await loadBunny(db, {});
  const keep = (v: string | undefined, old: string) => (v === undefined || v === '' ? old : v === '-' ? '' : v);
  const next: BunnySettings = {
    libraryId: patch.libraryId ?? settings.libraryId,
    cdnHostname: (patch.cdnHostname ?? settings.cdnHostname).replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
    apiKey: keep(patch.apiKey, settings.apiKey),
    tokenKey: keep(patch.tokenKey, settings.tokenKey),
  };
  const value = JSON.stringify(next);
  const exists = await db('app_config').where({ key: 'video_service' }).first();
  if (exists) await db('app_config').where({ key: 'video_service' }).update({ value, updated_at: nowIso() });
  else await db('app_config').insert({ key: 'video_service', value, updated_at: nowIso() });
  return next;
}

async function bunnyFetch<T>(s: BunnySettings, method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { AccessKey: s.apiKey, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new HttpError(502, 'Could not reach Bunny Stream.');
  }
  if (res.status === 401) throw new HttpError(502, 'Bunny rejected the API key. Check the Stream library API key.');
  if (res.status === 404) throw new HttpError(502, 'Bunny could not find that library or video. Check the library ID.');
  if (!res.ok) throw new HttpError(502, `Bunny Stream error (${res.status}).`);
  return (await res.json()) as T;
}

export async function createBunnyVideo(s: BunnySettings, title: string) {
  const v = await bunnyFetch<{ guid: string }>(s, 'POST', `/library/${encodeURIComponent(s.libraryId)}/videos`, { title: title.slice(0, 200) });
  if (!v.guid) throw new HttpError(502, 'Bunny did not return a video id.');
  return v.guid;
}

export async function getBunnyVideo(s: BunnySettings, guid: string) {
  const v = await bunnyFetch<{ status: number; encodeProgress?: number; length?: number; width?: number; height?: number }>(
    s,
    'GET',
    `/library/${encodeURIComponent(s.libraryId)}/videos/${encodeURIComponent(guid)}`,
  );
  return { status: v.status, label: BUNNY_STATUS[v.status] ?? `Status ${v.status}`, encodeProgress: v.encodeProgress ?? 0, lengthSec: v.length ?? 0, width: v.width, height: v.height };
}

export async function listBunnyVideos(s: BunnySettings) {
  return bunnyFetch<{ totalItems: number; items: { guid: string; status: number; title: string }[] }>(
    s,
    'GET',
    `/library/${encodeURIComponent(s.libraryId)}/videos?page=1&itemsPerPage=5&orderBy=date`,
  );
}

/** Short-lived TUS credentials so the browser uploads straight to Bunny without seeing the API key. */
export function tusCredentials(s: BunnySettings, guid: string, ttlSec = 6 * 3600) {
  const expire = Math.floor(Date.now() / 1000) + ttlSec;
  const signature = crypto.createHash('sha256').update(`${s.libraryId}${s.apiKey}${expire}${guid}`).digest('hex');
  return { AuthorizationSignature: signature, AuthorizationExpire: String(expire), VideoId: guid, LibraryId: s.libraryId };
}

const b64url = (buf: Buffer) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * Bunny advanced token authentication (HMAC-SHA256), path-based directory token so
 * every HLS rendition and segment under /{guid}/ inherits it.
 * token = "HS256-" + Base64URL(HMAC_SHA256(key, signature_path + expires + signing_data))
 * where signature_path = token_path and signing_data = "token_path=/{guid}/".
 */
export function signBunnyHls(host: string, guid: string, tokenKey: string, ttlSec = 3600, now = Date.now()) {
  const filePath = `/${guid}/playlist.m3u8`;
  if (!tokenKey) return `https://${host}${filePath}`;
  const expires = Math.floor(now / 1000) + ttlSec;
  const tokenPath = `/${guid}/`;
  const signingData = `token_path=${tokenPath}`;
  const hash = crypto.createHmac('sha256', tokenKey).update(`${tokenPath}${expires}${signingData}`).digest();
  const token = `HS256-${b64url(hash)}`;
  return `https://${host}/bcdn_token=${token}&expires=${expires}&token_path=${encodeURIComponent(tokenPath)}${filePath}`;
}

export function bunnyThumbnail(host: string, guid: string) {
  return `https://${host}/${guid}/thumbnail.jpg`;
}
