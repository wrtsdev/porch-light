import { z } from 'zod';
import { PIPELINE_STAGES } from '../shared/types.js';

// Server-side input validation. Every write endpoint parses with one of these.

const id = z.string().regex(/^[A-Za-z0-9_-]{2,64}$/);
const shortText = (max: number) => z.string().trim().max(max);
const iso = z.string().max(32);
const stage = z.enum(PIPELINE_STAGES as [string, ...string[]]);

export const signUpSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(8).max(200),
  displayName: shortText(60).min(1),
  referralCode: z.string().trim().toUpperCase().max(16).optional(),
});
export const signInSchema = z.object({ email: z.string().trim().toLowerCase().max(255), password: z.string().max(200) });

export const profilePatch = z.object({
  displayName: shortText(60).min(1).optional(),
  notificationPrefs: z.object({ newEpisodes: z.boolean(), promotions: z.boolean(), email: z.boolean() }).optional(),
  privacy: z.object({ analytics: z.boolean(), personalization: z.boolean(), marketingEmail: z.boolean() }).optional(),
});

export const progressSchema = z.object({
  episodeId: id,
  seriesId: id,
  positionSec: z.number().int().min(0).max(36000),
  durationSec: z.number().int().min(0).max(36000),
  completed: z.boolean(),
});

export const seriesSchema = z.object({
  id,
  slug: z.string().regex(/^[a-z0-9-]{0,120}$/),
  title: shortText(120).min(1),
  tagline: shortText(200),
  synopsis: shortText(4000),
  genres: z.array(shortText(40)).max(10),
  contentRating: z.enum(['TV-Y7', 'TV-G', 'TV-PG', 'TV-14', 'TV-MA']),
  status: z.enum(['published', 'demo', 'placeholder']),
  featured: z.boolean(),
  archived: z.boolean(),
  art: z.object({
    from: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    to: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    glow: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    motif: z.enum(['beam', 'moon', 'city', 'rose', 'star', 'lamp']),
  }),
  coverAssetId: id.nullish(),
  trailerEpisodeId: id.nullish(),
  seasonPriceCredits: z.number().int().min(0).max(100000),
  provisional: z.boolean(),
  createdAt: iso,
  trendingScore: z.number().int().min(0).max(1000),
  releasedAt: iso,
});

export const episodeSchema = z.object({
  id,
  seriesId: id,
  season: z.number().int().min(1).max(50),
  number: z.number().int().min(1).max(10000),
  title: shortText(120).min(1),
  logline: shortText(1000),
  durationSec: z.number().int().min(1).max(3600),
  status: z.enum(['published', 'demo', 'placeholder']),
  stage,
  access: z.enum(['free', 'premium']),
  priceCredits: z.number().int().min(0).max(100000),
  videoAssetId: id.nullish(),
  videoUrl: z.string().max(512).regex(/^(https:\/\/|demo:\/\/)/).nullish(),
  captionsVtt: z.string().max(200_000).nullish(),
  thumbnailAssetId: id.nullish(),
  publishAt: iso.nullish(),
  provisional: z.boolean(),
});

const rights = z.object({
  source: z.enum(['ai-generated', 'licensed', 'original-capture', 'unknown']),
  provider: shortText(120).optional(),
  license: shortText(1000),
  commercialUseCleared: z.boolean(),
  provenanceNotes: shortText(4000),
  likenessConsent: z.enum(['not-applicable', 'on-file', 'missing']),
});

export const resourceSchemas = {
  characters: z.object({
    id, seriesId: id, name: shortText(120).min(1), description: shortText(2000), personality: shortText(2000), biography: shortText(4000),
    wardrobe: shortText(2000), voiceProfile: shortText(1000), continuity: shortText(2000), generationPrompt: shortText(8000),
    referenceImageAssetIds: z.array(id).max(50), rights, provisional: z.boolean(),
  }),
  tasks: z.object({ id, seriesId: id, episodeId: id.nullish(), title: shortText(200).min(1), stage, assignee: shortText(120), dueDate: iso.nullish(), notes: shortText(4000) }),
  prompts: z.object({
    id, seriesId: id.nullish(), title: shortText(200).min(1), kind: z.enum(['character', 'scene', 'shot', 'voice', 'script', 'marketing']),
    provider: shortText(32), body: shortText(16000).min(1), tags: z.array(shortText(40)).max(30), updatedAt: iso,
  }),
  expenses: z.object({
    id, seriesId: id, episodeId: id.nullish(),
    category: z.enum(['generation-credits', 'regeneration', 'voice', 'editing-hours', 'marketing', 'music', 'other']),
    description: shortText(255).min(1), amountUsd: z.number().min(0).max(10_000_000), credits: z.number().int().min(0).optional(),
    hours: z.number().min(0).max(100000).optional(), date: iso, sample: z.boolean(),
  }),
  campaigns: z.object({
    id, name: shortText(120).min(1), channel: shortText(64), utmSource: z.string().regex(/^[a-z0-9_-]{1,64}$/),
    utmMedium: z.string().regex(/^[a-z0-9_-]{1,64}$/), utmCampaign: z.string().regex(/^[a-z0-9_-]{1,64}$/),
    landingSeriesId: id.nullish(), budgetUsd: z.number().min(0), status: z.enum(['draft', 'active', 'ended']),
  }),
  promos: z.object({ code: z.string().regex(/^[A-Z0-9]{4,20}$/), credits: z.number().int().min(1).max(10000), description: shortText(255), active: z.boolean() }),
} as const;

export const configPatch = z.object({
  freeEpisodesPerSeries: z.number().int().min(0).max(50).optional(),
  monthlyPriceUsd: z.number().min(0).max(1000).optional(),
  annualPriceUsd: z.number().min(0).max(10000).optional(),
  defaultEpisodeCredits: z.number().int().min(0).max(10000).optional(),
  referralRewardCredits: z.number().int().min(0).max(10000).optional(),
  adSupportedUnlocks: z.boolean().optional(),
  pricingIsProvisional: z.boolean().optional(),
  creditPacks: z.array(z.object({ id, credits: z.number().int().min(1), bonus: z.number().int().min(0), priceUsd: z.number().min(0) })).max(10).optional(),
});

const propVal = z.union([z.string().max(200), z.number(), z.boolean(), z.null()]);
export const eventsSchema = z.object({
  events: z
    .array(
      z.object({
        name: z.string().regex(/^[a-z_]{2,64}$/),
        props: z.record(z.string().max(40), propVal).optional(),
        at: iso,
        sessionId: z.string().max(64),
        utm: z.record(z.string().max(40), z.string().max(120)).optional(),
      }),
    )
    .max(50),
});
