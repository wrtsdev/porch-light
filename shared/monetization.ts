import type { Episode, MonetizationConfig, UserProfile, Series } from './types.js';

/**
 * Demonstration parameters from the Build 001 directive.
 * These are TEST ASSUMPTIONS, not approved commercial pricing.
 */
export const DEFAULT_MONETIZATION: MonetizationConfig = {
  freeEpisodesPerSeries: 3,
  monthlyPriceUsd: 7.99,
  annualPriceUsd: 69.99,
  defaultEpisodeCredits: 20, // Starter Kit v0.1 demo unlock price
  creditPacks: [
    { id: 'pack-100', credits: 100, bonus: 0, priceUsd: 1.99 },
    { id: 'pack-300', credits: 300, bonus: 30, priceUsd: 4.99 },
    { id: 'pack-700', credits: 700, bonus: 120, priceUsd: 9.99 },
  ],
  referralRewardCredits: 60,
  adSupportedUnlocks: true,
  pricingIsProvisional: true,
};

export type AccessDecision =
  | { allowed: true; reason: 'free' | 'subscription' | 'episode-unlock' | 'season-unlock' }
  | { allowed: false; reason: 'locked' | 'not-available'; priceCredits: number };

/**
 * Single source of truth for "may this viewer watch this episode?".
 * The web client calls it for UI hints; the API calls it again server-side
 * before returning a playable media URL. Never trust the client's answer.
 */
export function decideAccess(
  episode: Pick<Episode, 'id' | 'seriesId' | 'number' | 'access' | 'priceCredits' | 'status'>,
  user: Pick<UserProfile, 'subscription' | 'unlockedEpisodeIds' | 'unlockedSeriesIds'> | null,
  config: Pick<MonetizationConfig, 'freeEpisodesPerSeries'> = DEFAULT_MONETIZATION,
): AccessDecision {
  if (episode.status === 'placeholder') {
    return { allowed: false, reason: 'not-available', priceCredits: 0 };
  }
  if (episode.access === 'free' || episode.number <= config.freeEpisodesPerSeries) {
    return { allowed: true, reason: 'free' };
  }
  if (!user) return { allowed: false, reason: 'locked', priceCredits: episode.priceCredits };
  if (user.subscription.status === 'active' && user.subscription.plan !== 'none') {
    return { allowed: true, reason: 'subscription' };
  }
  if (user.unlockedSeriesIds.includes(episode.seriesId)) return { allowed: true, reason: 'season-unlock' };
  if (user.unlockedEpisodeIds.includes(episode.id)) return { allowed: true, reason: 'episode-unlock' };
  return { allowed: false, reason: 'locked', priceCredits: episode.priceCredits };
}

/** Episode access tier as configured: first N are free unless overridden. */
export function defaultAccessFor(number: number, config: MonetizationConfig = DEFAULT_MONETIZATION) {
  return number <= config.freeEpisodesPerSeries ? 'free' : 'premium';
}

export function seasonPriceCredits(series: Pick<Series, 'seasonPriceCredits'>) {
  return series.seasonPriceCredits;
}

/** Annual savings vs. 12 monthly payments, as a whole percent. */
export function annualSavingsPercent(config: MonetizationConfig = DEFAULT_MONETIZATION) {
  const yearly = config.monthlyPriceUsd * 12;
  return Math.round(((yearly - config.annualPriceUsd) / yearly) * 100);
}

export function formatUsd(n: number) {
  return `$${n.toFixed(2)}`;
}
