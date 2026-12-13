// camelCase <-> snake_case row mapping with JSON / boolean / numeric coercion.
// One declarative spec per table keeps the DB layer portable and small.

type Kind = 'str' | 'num' | 'bool' | 'json' | 'nstr';
type Spec = Record<string, [column: string, kind: Kind]>;

export const SPECS = {
  series: {
    id: ['id', 'str'], slug: ['slug', 'str'], title: ['title', 'str'], tagline: ['tagline', 'str'], synopsis: ['synopsis', 'str'],
    genres: ['genres', 'json'], contentRating: ['content_rating', 'str'], status: ['status', 'str'], featured: ['featured', 'bool'],
    archived: ['archived', 'bool'], art: ['art', 'json'], coverAssetId: ['cover_asset_id', 'nstr'], trailerEpisodeId: ['trailer_episode_id', 'nstr'],
    seasonPriceCredits: ['season_price_credits', 'num'], provisional: ['provisional', 'bool'], trendingScore: ['trending_score', 'num'],
    releasedAt: ['released_at', 'str'], createdAt: ['created_at', 'str'],
  },
  episodes: {
    id: ['id', 'str'], seriesId: ['series_id', 'str'], season: ['season', 'num'], number: ['number', 'num'], title: ['title', 'str'],
    logline: ['logline', 'str'], durationSec: ['duration_sec', 'num'], status: ['status', 'str'], stage: ['stage', 'str'], access: ['access', 'str'],
    priceCredits: ['price_credits', 'num'], videoAssetId: ['video_asset_id', 'nstr'], videoUrl: ['video_url', 'nstr'], captionsVtt: ['captions_vtt', 'nstr'],
    thumbnailAssetId: ['thumbnail_asset_id', 'nstr'], publishAt: ['publish_at', 'nstr'], provisional: ['provisional', 'bool'],
  },
  characters: {
    id: ['id', 'str'], seriesId: ['series_id', 'str'], name: ['name', 'str'], description: ['description', 'str'], personality: ['personality', 'str'],
    biography: ['biography', 'str'], wardrobe: ['wardrobe', 'str'], voiceProfile: ['voice_profile', 'str'], continuity: ['continuity', 'str'],
    generationPrompt: ['generation_prompt', 'str'], referenceImageAssetIds: ['reference_image_asset_ids', 'json'], provisional: ['provisional', 'bool'],
  },
  tasks: {
    id: ['id', 'str'], seriesId: ['series_id', 'str'], episodeId: ['episode_id', 'nstr'], title: ['title', 'str'], stage: ['stage', 'str'],
    assignee: ['assignee', 'str'], dueDate: ['due_date', 'nstr'], notes: ['notes', 'str'],
  },
  prompts: {
    id: ['id', 'str'], seriesId: ['series_id', 'nstr'], title: ['title', 'str'], kind: ['kind', 'str'], provider: ['provider', 'str'],
    body: ['body', 'str'], tags: ['tags', 'json'], updatedAt: ['updated_at', 'str'],
  },
  expenses: {
    id: ['id', 'str'], seriesId: ['series_id', 'str'], episodeId: ['episode_id', 'nstr'], category: ['category', 'str'], description: ['description', 'str'],
    amountUsd: ['amount_usd', 'num'], credits: ['credits', 'num'], hours: ['hours', 'num'], date: ['date', 'str'], sample: ['sample', 'bool'],
  },
  campaigns: {
    id: ['id', 'str'], name: ['name', 'str'], channel: ['channel', 'str'], utmSource: ['utm_source', 'str'], utmMedium: ['utm_medium', 'str'],
    utmCampaign: ['utm_campaign', 'str'], landingSeriesId: ['landing_series_id', 'nstr'], budgetUsd: ['budget_usd', 'num'], status: ['status', 'str'],
  },
  promos: { code: ['code', 'str'], credits: ['credits', 'num'], description: ['description', 'str'], active: ['active', 'bool'] },
} satisfies Record<string, Spec>;

export const TABLE = {
  series: 'series',
  episodes: 'episodes',
  characters: 'characters',
  tasks: 'production_tasks',
  prompts: 'generation_prompts',
  expenses: 'production_expenses',
  campaigns: 'marketing_campaigns',
  promos: 'promo_codes',
} as const;

export type SpecName = keyof typeof SPECS;

export function toRow(name: SpecName, input: object) {
  const obj = input as Record<string, unknown>;
  const row: Record<string, unknown> = {};
  for (const [field, [col, kind]] of Object.entries(SPECS[name] as Spec)) {
    if (!(field in obj)) continue;
    const v = obj[field];
    row[col] = kind === 'json' ? JSON.stringify(v ?? null) : kind === 'bool' ? !!v : v ?? null;
  }
  return row;
}

export function fromRow<T>(name: SpecName, row: Record<string, unknown>): T {
  const obj: Record<string, unknown> = {};
  for (const [field, [col, kind]] of Object.entries(SPECS[name] as Spec)) {
    const v = row[col];
    if (kind === 'json') obj[field] = v == null ? null : JSON.parse(String(v));
    else if (kind === 'bool') obj[field] = v === true || v === 1 || v === '1';
    else if (kind === 'num') obj[field] = v == null ? null : Number(v);
    else obj[field] = v ?? null;
  }
  return obj as T;
}

export const nowIso = () => new Date().toISOString();
