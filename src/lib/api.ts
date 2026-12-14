import type {
  AnalyticsEvent,
  Campaign,
  Character,
  Episode,
  GenerationPrompt,
  MonetizationConfig,
  PlanId,
  ProductionExpense,
  ProductionTask,
  PromoCode,
  Series,
  Transaction,
  UserProfile,
  ViewingProgress,
} from '../../shared/types';

export interface Playback {
  allowed: boolean;
  reason: string;
  priceCredits: number;
  src?: string;
  captionsUrl?: string;
}

export type PublicCharacter = Pick<Character, 'id' | 'seriesId' | 'name' | 'description' | 'personality' | 'biography'>;

export interface VideoServiceInfo {
  provider: 'bunny' | 'local';
  libraryId: string;
  cdnHostname: string;
  hasApiKey: boolean;
  tokenAuth: boolean;
  fromEnvironment: boolean;
}

export interface MediaStatus {
  label: string;
  ready: boolean;
  failed?: boolean;
  encodeProgress: number;
}

export interface UploadProgress {
  phase: 'uploading' | 'processing';
  pct: number;
}

export interface AuditEntry {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
}

export type StudioResource = 'characters' | 'tasks' | 'prompts' | 'expenses' | 'campaigns' | 'promos';
export interface StudioResourceMap {
  characters: Character;
  tasks: ProductionTask;
  prompts: GenerationPrompt;
  expenses: ProductionExpense;
  campaigns: Campaign;
  promos: PromoCode;
}

/**
 * Service interface used by every screen. Two implementations:
 *  - LocalApi: browser-only demo mode (localStorage + IndexedDB). Used for the
 *    interactive preview and offline development.
 *  - HttpApi: talks to the Express REST API (server/), which enforces auth,
 *    roles and entitlements server-side. Used on Hostinger.
 */
export interface PorchLightApi {
  readonly mode: 'local' | 'http';

  getSession(): Promise<UserProfile | null>;
  signIn(email: string, password: string): Promise<UserProfile>;
  signUp(email: string, password: string, displayName: string, referralCode?: string): Promise<UserProfile>;
  signOut(): Promise<void>;
  updateProfile(patch: Partial<Pick<UserProfile, 'displayName' | 'notificationPrefs' | 'privacy'>>): Promise<UserProfile>;

  listSeries(opts?: { includeArchived?: boolean }): Promise<Series[]>;
  listEpisodes(seriesId?: string): Promise<Episode[]>;
  getPlayback(episodeId: string): Promise<Playback>;
  /** Public character bios (no prompts, rights or internal notes). */
  listPublicCharacters(seriesId?: string): Promise<PublicCharacter[]>;

  listProgress(): Promise<ViewingProgress[]>;
  saveProgress(p: Omit<ViewingProgress, 'updatedAt'>): Promise<void>;
  listWatchlist(): Promise<string[]>;
  toggleWatchlist(seriesId: string): Promise<string[]>;
  listLikes(): Promise<string[]>;
  toggleLike(episodeId: string): Promise<string[]>;

  getConfig(): Promise<MonetizationConfig>;
  subscribe(plan: Exclude<PlanId, 'none'>): Promise<UserProfile>;
  cancelSubscription(): Promise<UserProfile>;
  buyCredits(packId: string): Promise<UserProfile>;
  unlockEpisode(episodeId: string): Promise<UserProfile>;
  unlockSeason(seriesId: string): Promise<UserProfile>;
  watchAdUnlock(episodeId: string): Promise<UserProfile>;
  redeemPromo(code: string): Promise<UserProfile>;
  listTransactions(): Promise<Transaction[]>;
  captureEmail(email: string, seriesId?: string): Promise<void>;
  requestDeletion(): Promise<void>;

  // StudioOS (admin / producer roles)
  saveSeries(s: Series): Promise<Series>;
  saveEpisode(e: Episode): Promise<Episode>;
  deleteEpisode(id: string): Promise<void>;
  /** Local disk / IndexedDB, or direct-to-Bunny Stream when the video service is set up. */
  attachVideo(episodeId: string, file: File, onProgress?: (p: UploadProgress) => void): Promise<Episode & { pendingAssetId?: string }>;
  mediaStatus(assetId: string): Promise<MediaStatus>;
  /** Character reference images: on the server (live site) or in this browser (demo). */
  addCharacterImage(characterId: string, file: File, madeWith: string): Promise<string[]>;
  removeCharacterImage(characterId: string, assetId: string): Promise<string[]>;
  imageUrl(assetId: string): Promise<string | undefined>;
  getVideoService(): Promise<VideoServiceInfo>;
  saveVideoService(patch: { libraryId?: string; cdnHostname?: string; apiKey?: string; tokenKey?: string }): Promise<VideoServiceInfo>;
  testVideoService(): Promise<{ ok: boolean; videoCount: number; tokenAuth: boolean; playback: { checked: boolean; ok?: boolean; status?: number; title?: string } }>;
  attachCaptions(episodeId: string, vtt: string): Promise<Episode>;
  list<K extends StudioResource>(resource: K): Promise<StudioResourceMap[K][]>;
  save<K extends StudioResource>(resource: K, item: StudioResourceMap[K]): Promise<StudioResourceMap[K]>;
  remove(resource: StudioResource, id: string): Promise<void>;
  updateConfig(patch: Partial<MonetizationConfig>): Promise<MonetizationConfig>;
  listAudit(): Promise<AuditEntry[]>;
  resetDemo(): Promise<void>;

  track(name: string, props?: AnalyticsEvent['props']): void;
  listEvents(): Promise<AnalyticsEvent[]>;
}

export class ApiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

export const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
