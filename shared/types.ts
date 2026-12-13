// Shared domain types used by the web client, the REST API and the tests.
// Keep this file free of runtime dependencies so it can be reused by future
// native iOS / Android clients (via codegen) without a backend rebuild.

export type Role = 'viewer' | 'admin' | 'producer' | 'analyst';

/** How "real" a piece of content is. Never show placeholders as finished footage. */
export type ContentStatus = 'published' | 'demo' | 'placeholder';

export type PipelineStage =
  | 'concept'
  | 'script'
  | 'storyboard'
  | 'generation'
  | 'editing'
  | 'review'
  | 'approved'
  | 'published';

export const PIPELINE_STAGES: PipelineStage[] = [
  'concept',
  'script',
  'storyboard',
  'generation',
  'editing',
  'review',
  'approved',
  'published',
];

export type AccessTier = 'free' | 'premium';

export interface Series {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  synopsis: string;
  genres: string[];
  contentRating: string; // e.g. TV-14
  status: ContentStatus;
  featured: boolean;
  archived: boolean;
  /** Palette used by generated cover art until real artwork is uploaded. */
  art: { from: string; to: string; glow: string; motif: 'beam' | 'moon' | 'city' | 'rose' | 'star' | 'lamp' };
  coverAssetId?: string | null;
  trailerEpisodeId?: string | null;
  seasonPriceCredits: number;
  /** Provisional flag: true until the founder approves titles / story. */
  provisional: boolean;
  createdAt: string;
  trendingScore: number;
  releasedAt: string;
}

export interface Episode {
  id: string;
  seriesId: string;
  season: number;
  number: number;
  title: string;
  logline: string;
  durationSec: number;
  status: ContentStatus;
  stage: PipelineStage;
  access: AccessTier;
  priceCredits: number;
  videoAssetId?: string | null;
  /** Remote/demo video URL (CDN in production). */
  videoUrl?: string | null;
  captionsVtt?: string | null;
  thumbnailAssetId?: string | null;
  publishAt?: string | null;
  provisional: boolean;
}

export interface Character {
  id: string;
  seriesId: string;
  name: string;
  description: string;
  personality: string;
  biography: string;
  wardrobe: string;
  voiceProfile: string;
  continuity: string;
  generationPrompt: string;
  referenceImageAssetIds: string[];
  rights: AssetRights;
  provisional: boolean;
}

export interface AssetRights {
  source: 'ai-generated' | 'licensed' | 'original-capture' | 'unknown';
  provider?: string;
  license: string;
  commercialUseCleared: boolean;
  provenanceNotes: string;
  likenessConsent: 'not-applicable' | 'on-file' | 'missing';
}

export interface ProductionTask {
  id: string;
  seriesId: string;
  episodeId?: string | null;
  title: string;
  stage: PipelineStage;
  assignee: string;
  dueDate?: string | null;
  notes: string;
}

export interface GenerationPrompt {
  id: string;
  seriesId?: string | null;
  title: string;
  kind: 'character' | 'scene' | 'shot' | 'voice' | 'script' | 'marketing';
  provider: string; // provider-independent label, e.g. "any-video", "elevenlabs"
  body: string;
  tags: string[];
  updatedAt: string;
}

export interface ProductionExpense {
  id: string;
  seriesId: string;
  episodeId?: string | null;
  category: 'generation-credits' | 'regeneration' | 'voice' | 'editing-hours' | 'marketing' | 'music' | 'other';
  description: string;
  amountUsd: number;
  credits?: number;
  hours?: number;
  date: string;
  sample: boolean;
}

export interface Campaign {
  id: string;
  name: string;
  channel: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  landingSeriesId?: string | null;
  budgetUsd: number;
  status: 'draft' | 'active' | 'ended';
}

export interface PromoCode {
  code: string;
  credits: number;
  description: string;
  active: boolean;
}

export interface MonetizationConfig {
  freeEpisodesPerSeries: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  defaultEpisodeCredits: number;
  creditPacks: { id: string; credits: number; bonus: number; priceUsd: number }[];
  referralRewardCredits: number;
  adSupportedUnlocks: boolean;
  /** Marked true while prices are test assumptions, not approved commercial pricing. */
  pricingIsProvisional: boolean;
}

export type PlanId = 'none' | 'monthly' | 'annual';

export interface Subscription {
  plan: PlanId;
  status: 'active' | 'canceled' | 'none';
  renewsAt?: string | null;
}

export interface Transaction {
  id: string;
  kind: 'subscription' | 'credit-pack' | 'episode-unlock' | 'season-unlock' | 'promo' | 'referral' | 'ad-unlock';
  description: string;
  amountUsd: number;
  credits: number; // + granted, - spent
  createdAt: string;
  simulated: true;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  roles: Role[];
  subscription: Subscription;
  creditBalance: number;
  unlockedEpisodeIds: string[];
  unlockedSeriesIds: string[];
  referralCode: string;
  notificationPrefs: { newEpisodes: boolean; promotions: boolean; email: boolean };
  privacy: { analytics: boolean; personalization: boolean; marketingEmail: boolean };
}

export interface ViewingProgress {
  episodeId: string;
  seriesId: string;
  positionSec: number;
  durationSec: number;
  completed: boolean;
  updatedAt: string;
}

export interface AnalyticsEvent {
  name: string;
  props?: Record<string, string | number | boolean | null>;
  at: string;
  sessionId: string;
  utm?: Record<string, string>;
}
