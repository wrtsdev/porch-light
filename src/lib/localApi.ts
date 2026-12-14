import demoVideo from '../assets/demo-ctl.mp4';
import {
  SEED_CAMPAIGNS,
  SEED_CHARACTERS,
  SEED_EPISODES,
  SEED_EXPENSES,
  SEED_PROMOS,
  SEED_PROMPTS,
  SEED_SERIES,
  SEED_TASKS,
} from '../../shared/seed';
import { DEFAULT_MONETIZATION, decideAccess } from '../../shared/monetization';
import type {
  AnalyticsEvent,
  Episode,
  MonetizationConfig,
  Series,
  Transaction,
  UserProfile,
  ViewingProgress,
} from '../../shared/types';
import { ApiError, uid, type AuditEntry, type PorchLightApi, type StudioResource, type StudioResourceMap } from './api';
import { getAssetUrl, putAsset, clearAssets, validateUpload } from './mediaStore';
import { currentAttribution, sessionId } from './analytics';

interface StoredUser {
  profile: UserProfile;
  passwordHash: string;
}

interface DemoState {
  version: number;
  config: MonetizationConfig;
  series: Series[];
  episodes: Episode[];
  characters: StudioResourceMap['characters'][];
  tasks: StudioResourceMap['tasks'][];
  prompts: StudioResourceMap['prompts'][];
  expenses: StudioResourceMap['expenses'][];
  campaigns: StudioResourceMap['campaigns'][];
  promos: StudioResourceMap['promos'][];
  users: StoredUser[];
  sessionUserId: string | null;
  progress: Record<string, ViewingProgress[]>;
  watchlist: Record<string, string[]>;
  likes: Record<string, string[]>;
  transactions: Record<string, Transaction[]>;
  redeemed: Record<string, string[]>;
  events: AnalyticsEvent[];
  audit: AuditEntry[];
}

const KEY = 'porchlight-demo-v1';
const VERSION = 1;
export const DEMO_PASSWORD = 'demo1234';

async function hash(pw: string) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`pl:${pw}`));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return `plain:${pw}`; // non-secure contexts; demo mode only
  }
}

function makeProfile(id: string, email: string, displayName: string, roles: UserProfile['roles']): UserProfile {
  return {
    id,
    email,
    displayName,
    roles,
    subscription: { plan: 'none', status: 'none', renewsAt: null },
    creditBalance: 100, // Starter Kit demo balance
    unlockedEpisodeIds: [],
    unlockedSeriesIds: [],
    referralCode: id.slice(-6).toUpperCase(),
    notificationPrefs: { newEpisodes: true, promotions: false, email: true },
    privacy: { analytics: true, personalization: true, marketingEmail: false },
  };
}

async function freshState(): Promise<DemoState> {
  const h = await hash(DEMO_PASSWORD);
  return {
    version: VERSION,
    config: { ...DEFAULT_MONETIZATION },
    series: structuredClone(SEED_SERIES),
    episodes: structuredClone(SEED_EPISODES),
    characters: structuredClone(SEED_CHARACTERS),
    tasks: structuredClone(SEED_TASKS),
    prompts: structuredClone(SEED_PROMPTS),
    expenses: structuredClone(SEED_EXPENSES),
    campaigns: structuredClone(SEED_CAMPAIGNS),
    promos: structuredClone(SEED_PROMOS),
    users: [
      { profile: makeProfile('usr-viewer', 'viewer@demo.porchlight', 'Demo Viewer', ['viewer']), passwordHash: h },
      { profile: makeProfile('usr-admin', 'founder@demo.porchlight', 'Founder (demo)', ['viewer', 'admin']), passwordHash: h },
    ],
    sessionUserId: null,
    progress: {},
    watchlist: {},
    likes: {},
    transactions: {},
    redeemed: {},
    events: [],
    audit: [],
  };
}

/** localStorage with an in-memory fallback (sandboxed iframes may block it). */
class SafeStore {
  private mem = new Map<string, string>();
  get(k: string) {
    try {
      return localStorage.getItem(k);
    } catch {
      return this.mem.get(k) ?? null;
    }
  }
  set(k: string, v: string) {
    this.mem.set(k, v);
    try {
      localStorage.setItem(k, v);
    } catch {
      /* memory only */
    }
  }
  del(k: string) {
    this.mem.delete(k);
    try {
      localStorage.removeItem(k);
    } catch {
      /* ignore */
    }
  }
}

export class LocalApi implements PorchLightApi {
  readonly mode = 'local' as const;
  private store = new SafeStore();
  private state: DemoState | null = null;
  private loading: Promise<DemoState> | null = null;

  private async db(): Promise<DemoState> {
    if (this.state) return this.state;
    if (!this.loading) {
      this.loading = (async () => {
        const raw = this.store.get(KEY);
        let s: DemoState | null = null;
        if (raw) {
          try {
            s = JSON.parse(raw);
            if (s?.version !== VERSION) s = null;
          } catch {
            s = null;
          }
        }
        this.state = s ?? (await freshState());
        this.persist();
        return this.state;
      })();
    }
    return this.loading;
  }

  private persist() {
    if (this.state) this.store.set(KEY, JSON.stringify(this.state));
  }

  private async me(required = true): Promise<StoredUser | null> {
    const s = await this.db();
    const u = s.users.find((x) => x.profile.id === s.sessionUserId) ?? null;
    if (!u && required) throw new ApiError('Please sign in to continue.', 401);
    return u;
  }

  private async requireRole(...roles: UserProfile['roles']) {
    const u = await this.me();
    if (!u!.profile.roles.some((r) => roles.includes(r))) throw new ApiError('Not authorized for StudioOS.', 403);
    return u!;
  }

  private async audit(action: string, target: string) {
    const s = await this.db();
    const u = await this.me(false);
    s.audit.unshift({ id: uid('aud'), at: new Date().toISOString(), actor: u?.profile.email ?? 'anonymous', action, target });
    s.audit = s.audit.slice(0, 500);
  }

  private async addTx(u: StoredUser, t: Omit<Transaction, 'id' | 'createdAt' | 'simulated'>) {
    const s = await this.db();
    (s.transactions[u.profile.id] ??= []).unshift({ ...t, id: uid('txn'), createdAt: new Date().toISOString(), simulated: true });
  }

  // ---------- auth ----------
  async getSession() {
    return (await this.me(false))?.profile ?? null;
  }
  async signIn(email: string, password: string) {
    const s = await this.db();
    const u = s.users.find((x) => x.profile.email.toLowerCase() === email.trim().toLowerCase());
    if (!u || u.passwordHash !== (await hash(password))) throw new ApiError('Email or password is incorrect.', 401);
    s.sessionUserId = u.profile.id;
    this.track('sign_in');
    this.persist();
    return u.profile;
  }
  async signUp(email: string, password: string, displayName: string, referralCode?: string) {
    const s = await this.db();
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new ApiError('Enter a valid email address.');
    if (password.length < 8) throw new ApiError('Password must be at least 8 characters.');
    if (s.users.some((x) => x.profile.email === clean)) throw new ApiError('An account with that email already exists.');
    const profile = makeProfile(uid('usr'), clean, displayName.trim().slice(0, 60) || 'Viewer', ['viewer']);
    const user = { profile, passwordHash: await hash(password) };
    s.users.push(user);
    s.sessionUserId = profile.id;
    if (referralCode) {
      const referrer = s.users.find((x) => x.profile.referralCode === referralCode.toUpperCase() && x.profile.id !== profile.id);
      if (referrer) {
        referrer.profile.creditBalance += s.config.referralRewardCredits;
        profile.creditBalance += s.config.referralRewardCredits;
        await this.addTx(referrer, { kind: 'referral', description: `Referral reward (${clean})`, amountUsd: 0, credits: s.config.referralRewardCredits });
        await this.addTx(user, { kind: 'referral', description: 'Welcome referral bonus', amountUsd: 0, credits: s.config.referralRewardCredits });
      }
    }
    this.track('sign_up', { referred: !!referralCode });
    this.persist();
    return profile;
  }
  async signOut() {
    const s = await this.db();
    s.sessionUserId = null;
    this.persist();
  }
  async updateProfile(patch: Partial<Pick<UserProfile, 'displayName' | 'notificationPrefs' | 'privacy'>>) {
    const u = (await this.me())!;
    Object.assign(u.profile, patch);
    this.persist();
    return u.profile;
  }

  // ---------- catalog ----------
  async listSeries(opts?: { includeArchived?: boolean }) {
    const s = await this.db();
    return s.series.filter((x) => opts?.includeArchived || !x.archived);
  }
  async listEpisodes(seriesId?: string) {
    const s = await this.db();
    return s.episodes
      .filter((e) => !seriesId || e.seriesId === seriesId)
      .sort((a, b) => a.season - b.season || a.number - b.number);
  }
  async getPlayback(episodeId: string) {
    const s = await this.db();
    const ep = s.episodes.find((e) => e.id === episodeId);
    if (!ep) throw new ApiError('Episode not found', 404);
    const u = await this.me(false);
    const d = decideAccess(ep, u?.profile ?? null, s.config);
    if (!d.allowed) return { allowed: false, reason: d.reason, priceCredits: d.priceCredits };
    let src: string | undefined;
    if (ep.videoAssetId) src = await getAssetUrl(ep.videoAssetId);
    if (!src && ep.videoUrl === 'demo://chasing-the-light') src = demoVideo;
    else if (!src && ep.videoUrl && /^https:\/\//.test(ep.videoUrl)) src = ep.videoUrl;
    const captionsUrl = ep.captionsVtt ? URL.createObjectURL(new Blob([ep.captionsVtt], { type: 'text/vtt' })) : undefined;
    return { allowed: !!src, reason: src ? d.reason : 'no-media', priceCredits: 0, src, captionsUrl };
  }

  async listPublicCharacters(seriesId?: string) {
    const s = await this.db();
    return s.characters
      .filter((c) => !seriesId || c.seriesId === seriesId)
      .map(({ id, seriesId, name, description, personality, biography }) => ({ id, seriesId, name, description, personality, biography }));
  }

  // ---------- viewer ----------
  async listProgress() {
    const u = await this.me(false);
    if (!u) return [];
    return (await this.db()).progress[u.profile.id] ?? [];
  }
  async saveProgress(p: Omit<ViewingProgress, 'updatedAt'>) {
    const u = await this.me(false);
    if (!u) return;
    const s = await this.db();
    const list = (s.progress[u.profile.id] ??= []);
    const i = list.findIndex((x) => x.episodeId === p.episodeId);
    const row = { ...p, updatedAt: new Date().toISOString() };
    if (i >= 0) list[i] = row;
    else list.push(row);
    this.persist();
  }
  async listWatchlist() {
    const u = await this.me(false);
    return u ? (await this.db()).watchlist[u.profile.id] ?? [] : [];
  }
  async toggleWatchlist(seriesId: string) {
    const u = (await this.me())!;
    const s = await this.db();
    const list = (s.watchlist[u.profile.id] ??= []);
    const i = list.indexOf(seriesId);
    if (i >= 0) list.splice(i, 1);
    else list.unshift(seriesId);
    this.track(i >= 0 ? 'watchlist_remove' : 'watchlist_add', { seriesId });
    this.persist();
    return [...list];
  }
  async listLikes() {
    const u = await this.me(false);
    return u ? (await this.db()).likes[u.profile.id] ?? [] : [];
  }
  async toggleLike(episodeId: string) {
    const u = (await this.me())!;
    const s = await this.db();
    const list = (s.likes[u.profile.id] ??= []);
    const i = list.indexOf(episodeId);
    if (i >= 0) list.splice(i, 1);
    else list.push(episodeId);
    this.track('like_toggle', { episodeId, liked: i < 0 });
    this.persist();
    return [...list];
  }

  // ---------- commerce (simulated) ----------
  async getConfig() {
    return (await this.db()).config;
  }
  async subscribe(plan: 'monthly' | 'annual') {
    const u = (await this.me())!;
    const s = await this.db();
    const days = plan === 'monthly' ? 30 : 365;
    u.profile.subscription = { plan, status: 'active', renewsAt: new Date(Date.now() + days * 864e5).toISOString() };
    await this.addTx(u, {
      kind: 'subscription',
      description: `${plan === 'monthly' ? 'Monthly' : 'Annual'} subscription (simulated)`,
      amountUsd: plan === 'monthly' ? s.config.monthlyPriceUsd : s.config.annualPriceUsd,
      credits: 0,
    });
    this.track('purchase_completed', { kind: 'subscription', plan, simulated: true });
    this.persist();
    return u.profile;
  }
  async cancelSubscription() {
    const u = (await this.me())!;
    u.profile.subscription = { ...u.profile.subscription, status: 'canceled' };
    this.track('subscription_cancelled');
    this.persist();
    return u.profile;
  }
  async buyCredits(packId: string) {
    const u = (await this.me())!;
    const s = await this.db();
    const pack = s.config.creditPacks.find((p) => p.id === packId);
    if (!pack) throw new ApiError('Unknown credit pack');
    const total = pack.credits + pack.bonus;
    u.profile.creditBalance += total;
    await this.addTx(u, { kind: 'credit-pack', description: `${total} credits (simulated)`, amountUsd: pack.priceUsd, credits: total });
    this.track('purchase_completed', { kind: 'credits', packId, credits: total, simulated: true });
    this.persist();
    return u.profile;
  }
  async unlockEpisode(episodeId: string) {
    const u = (await this.me())!;
    const s = await this.db();
    const ep = s.episodes.find((e) => e.id === episodeId);
    if (!ep) throw new ApiError('Episode not found', 404);
    if (ep.status === 'placeholder') throw new ApiError('This episode has not been produced yet.');
    if (decideAccess(ep, u.profile, s.config).allowed) return u.profile;
    if (u.profile.creditBalance < ep.priceCredits) throw new ApiError('Not enough credits.', 402);
    u.profile.creditBalance -= ep.priceCredits;
    u.profile.unlockedEpisodeIds.push(ep.id);
    await this.addTx(u, { kind: 'episode-unlock', description: `Unlocked Ep ${ep.number}: ${ep.title}`, amountUsd: 0, credits: -ep.priceCredits });
    this.track('episode_unlock', { episodeId, credits: ep.priceCredits });
    this.persist();
    return u.profile;
  }
  async unlockSeason(seriesId: string) {
    const u = (await this.me())!;
    const s = await this.db();
    const ser = s.series.find((x) => x.id === seriesId);
    if (!ser) throw new ApiError('Series not found', 404);
    if (u.profile.unlockedSeriesIds.includes(seriesId)) return u.profile;
    if (u.profile.creditBalance < ser.seasonPriceCredits) throw new ApiError('Not enough credits.', 402);
    u.profile.creditBalance -= ser.seasonPriceCredits;
    u.profile.unlockedSeriesIds.push(seriesId);
    await this.addTx(u, { kind: 'season-unlock', description: `Full season: ${ser.title}`, amountUsd: 0, credits: -ser.seasonPriceCredits });
    this.track('season_unlock', { seriesId });
    this.persist();
    return u.profile;
  }
  async watchAdUnlock(episodeId: string) {
    const u = (await this.me())!;
    const s = await this.db();
    if (!s.config.adSupportedUnlocks) throw new ApiError('Ad-supported unlocks are disabled.');
    const ep = s.episodes.find((e) => e.id === episodeId);
    if (!ep || ep.status === 'placeholder') throw new ApiError('Episode unavailable');
    if (!u.profile.unlockedEpisodeIds.includes(ep.id)) u.profile.unlockedEpisodeIds.push(ep.id);
    await this.addTx(u, { kind: 'ad-unlock', description: `Ad-supported unlock: Ep ${ep.number}`, amountUsd: 0, credits: 0 });
    this.track('ad_unlock', { episodeId });
    this.persist();
    return u.profile;
  }
  async redeemPromo(code: string) {
    const u = (await this.me())!;
    const s = await this.db();
    const c = code.trim().toUpperCase();
    const promo = s.promos.find((p) => p.code === c && p.active);
    if (!promo) throw new ApiError('That code is not valid.');
    const used = (s.redeemed[u.profile.id] ??= []);
    if (used.includes(c)) throw new ApiError('You already used this code.');
    used.push(c);
    u.profile.creditBalance += promo.credits;
    await this.addTx(u, { kind: 'promo', description: `Promo ${c}`, amountUsd: 0, credits: promo.credits });
    this.track('promo_redeem', { code: c });
    this.persist();
    return u.profile;
  }
  async listTransactions() {
    const u = await this.me(false);
    return u ? (await this.db()).transactions[u.profile.id] ?? [] : [];
  }

  async captureEmail(email: string, seriesId?: string) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError('Enter a valid email address.');
  }
  async requestDeletion() {
    const u = (await this.me())!;
    await this.audit('account.deletion_requested', u.profile.id);
    this.persist();
  }

  // ---------- StudioOS ----------
  async saveSeries(series: Series) {
    await this.requireRole('admin', 'producer');
    const s = await this.db();
    const i = s.series.findIndex((x) => x.id === series.id);
    if (!series.title.trim()) throw new ApiError('Title is required.');
    series.slug = series.slug || series.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    if (s.series.some((x) => x.slug === series.slug && x.id !== series.id)) throw new ApiError('Another series already uses that URL slug.');
    if (i >= 0) s.series[i] = series;
    else s.series.push(series);
    await this.audit(i >= 0 ? 'series.update' : 'series.create', series.title);
    this.persist();
    return series;
  }
  async saveEpisode(ep: Episode) {
    await this.requireRole('admin', 'producer');
    const s = await this.db();
    const i = s.episodes.findIndex((x) => x.id === ep.id);
    if (i >= 0) s.episodes[i] = ep;
    else s.episodes.push(ep);
    await this.audit(i >= 0 ? 'episode.update' : 'episode.create', `${ep.seriesId} #${ep.number}`);
    this.persist();
    return ep;
  }
  async deleteEpisode(id: string) {
    await this.requireRole('admin');
    const s = await this.db();
    s.episodes = s.episodes.filter((e) => e.id !== id);
    await this.audit('episode.delete', id);
    this.persist();
  }
  async attachVideo(episodeId: string, file: File) {
    await this.requireRole('admin', 'producer');
    const err = validateUpload(file, 'video');
    if (err) throw new ApiError(err);
    const s = await this.db();
    const ep = s.episodes.find((e) => e.id === episodeId);
    if (!ep) throw new ApiError('Episode not found', 404);
    const assetId = uid('vid');
    await putAsset(assetId, file);
    ep.videoAssetId = assetId;
    if (ep.status === 'placeholder') ep.status = 'demo';
    await this.audit('episode.video_attach', `${ep.id} ← ${file.name}`);
    this.persist();
    return ep;
  }
  async addCharacterImage(characterId: string, file: File) {
    await this.requireRole('admin', 'producer');
    const err = validateUpload(file, 'image');
    if (err) throw new ApiError(err);
    const s = await this.db();
    const c = s.characters.find((x) => x.id === characterId);
    if (!c) throw new ApiError('Save the character first, then add images.');
    const id = uid('img');
    await putAsset(id, file);
    c.referenceImageAssetIds = [...c.referenceImageAssetIds, id];
    await this.audit('character.image_add', `${c.name} <- ${file.name}`);
    this.persist();
    return c.referenceImageAssetIds;
  }
  async removeCharacterImage(characterId: string, assetId: string) {
    await this.requireRole('admin', 'producer');
    const s = await this.db();
    const c = s.characters.find((x) => x.id === characterId);
    if (!c) throw new ApiError('Character not found', 404);
    c.referenceImageAssetIds = c.referenceImageAssetIds.filter((x) => x !== assetId);
    this.persist();
    return c.referenceImageAssetIds;
  }
  imageUrl(assetId: string) {
    return getAssetUrl(assetId);
  }
  async mediaStatus() {
    return { label: 'Ready', ready: true, encodeProgress: 100 };
  }
  async getVideoService() {
    return { provider: 'local' as const, libraryId: '', cdnHostname: '', hasApiKey: false, tokenAuth: false, fromEnvironment: false };
  }
  async saveVideoService(): Promise<never> {
    throw new ApiError('The video service is configured on the live site, not in demo mode.');
  }
  async testVideoService(): Promise<never> {
    throw new ApiError('The video service is configured on the live site, not in demo mode.');
  }
  async attachCaptions(episodeId: string, vtt: string) {
    await this.requireRole('admin', 'producer');
    if (!vtt.trimStart().startsWith('WEBVTT')) throw new ApiError('Captions must be WebVTT (start with "WEBVTT").');
    const s = await this.db();
    const ep = s.episodes.find((e) => e.id === episodeId);
    if (!ep) throw new ApiError('Episode not found', 404);
    ep.captionsVtt = vtt.slice(0, 200_000);
    await this.audit('episode.captions', ep.id);
    this.persist();
    return ep;
  }
  async list<K extends StudioResource>(resource: K) {
    if (resource !== 'promos') await this.requireRole('admin', 'producer', 'analyst');
    return (await this.db())[resource] as StudioResourceMap[K][];
  }
  async save<K extends StudioResource>(resource: K, item: StudioResourceMap[K]) {
    await this.requireRole('admin', 'producer');
    const s = await this.db();
    const list = s[resource] as StudioResourceMap[K][];
    const key = (x: StudioResourceMap[K]) => ('id' in x ? x.id : (x as { code: string }).code);
    const i = list.findIndex((x) => key(x) === key(item));
    if (i >= 0) list[i] = item;
    else list.unshift(item);
    await this.audit(`${resource}.${i >= 0 ? 'update' : 'create'}`, key(item));
    this.persist();
    return item;
  }
  async remove(resource: StudioResource, id: string) {
    await this.requireRole('admin');
    const s = await this.db();
    (s[resource] as unknown[]) = (s[resource] as { id?: string; code?: string }[]).filter((x) => (x.id ?? x.code) !== id);
    await this.audit(`${resource}.delete`, id);
    this.persist();
  }
  async updateConfig(patch: Partial<MonetizationConfig>) {
    await this.requireRole('admin');
    const s = await this.db();
    s.config = { ...s.config, ...patch };
    await this.audit('config.update', Object.keys(patch).join(','));
    this.persist();
    return s.config;
  }
  async listAudit() {
    await this.requireRole('admin', 'analyst');
    return (await this.db()).audit;
  }
  async resetDemo() {
    this.store.del(KEY);
    this.state = null;
    this.loading = null;
    await clearAssets();
    await this.db();
  }

  // ---------- analytics ----------
  track(name: string, props?: AnalyticsEvent['props']) {
    void this.db().then((s) => {
      const u = s.users.find((x) => x.profile.id === s.sessionUserId);
      if (u && !u.profile.privacy.analytics) return; // honour consent
      s.events.push({ name, props, at: new Date().toISOString(), sessionId: sessionId(), utm: currentAttribution() });
      if (s.events.length > 2000) s.events = s.events.slice(-2000);
      this.persist();
    });
  }
  async listEvents() {
    return (await this.db()).events;
  }
}
