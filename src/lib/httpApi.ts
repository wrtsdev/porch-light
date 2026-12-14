import type { AnalyticsEvent, Episode, MonetizationConfig, Series, UserProfile, ViewingProgress } from '../../shared/types';
import { ApiError, type MediaStatus, type PorchLightApi, type StudioResource, type StudioResourceMap, type UploadProgress, type VideoServiceInfo } from './api';
import { tusUpload } from './tus';
import { currentAttribution, sessionId } from './analytics';

/** One idempotency key per purchase click, so retries never double-charge. */
const idem = () => ({ 'Idempotency-Key': `pl_${crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now()}` });

/** REST client for the Express API in server/. Auth uses an httpOnly session cookie. */
export class HttpApi implements PorchLightApi {
  readonly mode = 'http' as const;
  private queue: AnalyticsEvent[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(private base = '/api') {}

  private async req<T>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<T> {
    const init: RequestInit = { method, credentials: 'same-origin', headers: { ...extra } };
    if (body instanceof Blob) init.body = body;
    else if (body !== undefined) {
      (init.headers as Record<string, string>)['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    // CSRF defence: the server only accepts state-changing requests carrying this header.
    (init.headers as Record<string, string>)['X-Requested-With'] = 'porchlight';
    const res = await fetch(this.base + path, init);
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
    return data as T;
  }

  getSession = () => this.req<UserProfile | null>('GET', '/auth/session');
  signIn = (email: string, password: string) => this.req<UserProfile>('POST', '/auth/signin', { email, password });
  signUp = (email: string, password: string, displayName: string, referralCode?: string) =>
    this.req<UserProfile>('POST', '/auth/signup', { email, password, displayName, referralCode });
  signOut = () => this.req<void>('POST', '/auth/signout');
  updateProfile = (patch: Partial<Pick<UserProfile, 'displayName' | 'notificationPrefs' | 'privacy'>>) =>
    this.req<UserProfile>('PATCH', '/me', patch);

  listSeries = (opts?: { includeArchived?: boolean }) =>
    this.req<Series[]>('GET', `/series${opts?.includeArchived ? '?includeArchived=1' : ''}`);
  listEpisodes = (seriesId?: string) => this.req<Episode[]>('GET', `/episodes${seriesId ? `?seriesId=${encodeURIComponent(seriesId)}` : ''}`);
  getPlayback = (episodeId: string) => this.req<Awaited<ReturnType<PorchLightApi['getPlayback']>>>('GET', `/episodes/${episodeId}/playback`);

  listPublicCharacters = (seriesId?: string) =>
    this.req<Awaited<ReturnType<PorchLightApi['listPublicCharacters']>>>('GET', `/characters${seriesId ? `?seriesId=${encodeURIComponent(seriesId)}` : ''}`);
  listProgress = () => this.req<ViewingProgress[]>('GET', '/me/progress');
  saveProgress = (p: Omit<ViewingProgress, 'updatedAt'>) => this.req<void>('PUT', '/me/progress', p);
  listWatchlist = () => this.req<string[]>('GET', '/me/watchlist');
  toggleWatchlist = (seriesId: string) => this.req<string[]>('POST', '/me/watchlist/toggle', { seriesId });
  listLikes = () => this.req<string[]>('GET', '/me/likes');
  toggleLike = (episodeId: string) => this.req<string[]>('POST', '/me/likes/toggle', { episodeId });

  getConfig = () => this.req<MonetizationConfig>('GET', '/commerce/config');
  subscribe = (plan: 'monthly' | 'annual') => this.req<UserProfile>('POST', '/commerce/subscribe', { plan }, idem());
  cancelSubscription = () => this.req<UserProfile>('POST', '/commerce/cancel');
  buyCredits = (packId: string) => this.req<UserProfile>('POST', '/commerce/credits', { packId }, idem());
  unlockEpisode = (episodeId: string) => this.req<UserProfile>('POST', '/commerce/unlock-episode', { episodeId }, idem());
  unlockSeason = (seriesId: string) => this.req<UserProfile>('POST', '/commerce/unlock-season', { seriesId }, idem());
  watchAdUnlock = (episodeId: string) => this.req<UserProfile>('POST', '/commerce/ad-unlock', { episodeId });
  redeemPromo = (code: string) => this.req<UserProfile>('POST', '/commerce/promo', { code });
  captureEmail = (email: string, seriesId?: string) => this.req<void>('POST', '/marketing/email', { email, seriesId, consent: true, utm: currentAttribution() });
  requestDeletion = () => this.req<void>('POST', '/me/delete-request');
  listTransactions = () => this.req<Awaited<ReturnType<PorchLightApi['listTransactions']>>>('GET', '/commerce/transactions');

  saveSeries = (s: Series) => this.req<Series>('PUT', `/studio/series/${s.id}`, s);
  saveEpisode = (e: Episode) => this.req<Episode>('PUT', `/studio/episodes/${e.id}`, e);
  deleteEpisode = (id: string) => this.req<void>('DELETE', `/studio/episodes/${id}`);
  /**
   * With Bunny Stream set up: the server creates the video and signs short-lived TUS
   * credentials, the browser uploads straight to Bunny (the app server never carries
   * the bytes), then the server links it. Otherwise: raw streamed upload to the app server.
   */
  attachVideo = async (episodeId: string, file: File, onProgress?: (p: UploadProgress) => void) => {
    const svc = await this.getVideoService();
    if (svc.provider !== 'bunny') {
      return this.req<Episode>('POST', `/studio/episodes/${episodeId}/video`, file, { 'Content-Type': file.type, 'X-Filename': file.name.replace(/[^A-Za-z0-9._ -]/g, '') });
    }
    const start = await this.req<{ assetId: string; endpoint: string; headers: Record<string, string>; metadata: Record<string, string> }>(
      'POST',
      `/studio/episodes/${episodeId}/video/bunny`,
      { filename: file.name, mime: file.type, size: file.size },
    );
    await tusUpload(file, start.endpoint, start.headers, start.metadata, (pct) => onProgress?.({ phase: 'uploading', pct }));
    onProgress?.({ phase: 'processing', pct: 0 });
    const ep = await this.req<Episode>('POST', `/studio/episodes/${episodeId}/video/bunny/${start.assetId}/complete`, {});
    return { ...ep, pendingAssetId: start.assetId };
  };
  addCharacterImage = async (characterId: string, file: File, madeWith: string) =>
    (
      await this.req<{ referenceImageAssetIds: string[] }>('POST', `/studio/characters/${encodeURIComponent(characterId)}/images`, file, {
        'Content-Type': file.type,
        'X-Filename': file.name.replace(/[^A-Za-z0-9._ -]/g, ''),
        'X-Made-With': madeWith.replace(/[^A-Za-z0-9 ._()-]/g, '').slice(0, 80),
      })
    ).referenceImageAssetIds;
  removeCharacterImage = async (characterId: string, assetId: string) =>
    (await this.req<{ referenceImageAssetIds: string[] }>('DELETE', `/studio/characters/${encodeURIComponent(characterId)}/images/${encodeURIComponent(assetId)}`))
      .referenceImageAssetIds;
  imageUrl = async (assetId: string) => `${this.base}/studio/media/${encodeURIComponent(assetId)}/file`;
  mediaStatus = (assetId: string) => this.req<MediaStatus>('GET', `/studio/media/${assetId}/status`);
  getVideoService = () => this.req<VideoServiceInfo>('GET', '/studio/video-service');
  saveVideoService = (patch: { libraryId?: string; cdnHostname?: string; apiKey?: string; tokenKey?: string }) =>
    this.req<VideoServiceInfo>('PUT', '/studio/video-service', patch);
  testVideoService = () => this.req<Awaited<ReturnType<PorchLightApi['testVideoService']>>>('POST', '/studio/video-service/test', {});
  attachCaptions = (episodeId: string, vtt: string) => this.req<Episode>('PUT', `/studio/episodes/${episodeId}/captions`, { vtt });
  list = <K extends StudioResource>(resource: K) => this.req<StudioResourceMap[K][]>('GET', `/studio/${resource}`);
  save = <K extends StudioResource>(resource: K, item: StudioResourceMap[K]) =>
    this.req<StudioResourceMap[K]>('PUT', `/studio/${resource}/${encodeURIComponent('id' in item ? item.id : (item as { code: string }).code)}`, item);
  remove = (resource: StudioResource, id: string) => this.req<void>('DELETE', `/studio/${resource}/${encodeURIComponent(id)}`);
  updateConfig = (patch: Partial<MonetizationConfig>) => this.req<MonetizationConfig>('PATCH', '/studio/config', patch);
  listAudit = () => this.req<Awaited<ReturnType<PorchLightApi['listAudit']>>>('GET', '/studio/audit');
  resetDemo = async () => {
    throw new ApiError('Reset is only available in demo mode.');
  };

  track(name: string, props?: AnalyticsEvent['props']) {
    this.queue.push({ name, props, at: new Date().toISOString(), sessionId: sessionId(), utm: currentAttribution() });
    if (!this.timer) {
      this.timer = setTimeout(() => {
        const batch = this.queue.splice(0);
        this.timer = null;
        void this.req('POST', '/events', { events: batch }).catch(() => undefined);
      }, 2000);
    }
  }
  listEvents = () => this.req<AnalyticsEvent[]>('GET', '/studio/events');
}
