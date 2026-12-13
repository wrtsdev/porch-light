import { describe, expect, it } from 'vitest';
import { DEFAULT_MONETIZATION, annualSavingsPercent, decideAccess } from '../shared/monetization';
import type { UserProfile } from '../shared/types';

const ep = (number: number, extra: Partial<{ access: 'free' | 'premium'; status: 'demo' | 'placeholder' | 'published' }> = {}) => ({
  id: `e${number}`, seriesId: 's1', number, access: extra.access ?? (number <= 3 ? 'free' : 'premium'), priceCredits: 20, status: extra.status ?? 'demo',
}) as const;
const user = (p: Partial<Pick<UserProfile, 'subscription' | 'unlockedEpisodeIds' | 'unlockedSeriesIds'>> = {}) => ({
  subscription: { plan: 'none' as const, status: 'none' as const }, unlockedEpisodeIds: [], unlockedSeriesIds: [], ...p,
});

describe('decideAccess (shared entitlement logic)', () => {
  it('first three episodes are free, even anonymously', () => {
    expect(decideAccess(ep(1), null)).toEqual({ allowed: true, reason: 'free' });
    expect(decideAccess(ep(3), null).allowed).toBe(true);
  });
  it('episode 4 is locked for anonymous and free users with its price', () => {
    expect(decideAccess(ep(4), null)).toEqual({ allowed: false, reason: 'locked', priceCredits: 20 });
    expect(decideAccess(ep(4), user()).allowed).toBe(false);
  });
  it('placeholders are never playable, even for subscribers', () => {
    const sub = user({ subscription: { plan: 'monthly', status: 'active' } });
    expect(decideAccess(ep(1, { status: 'placeholder' }), sub)).toMatchObject({ allowed: false, reason: 'not-available' });
  });
  it('active subscription unlocks premium; canceled does not', () => {
    expect(decideAccess(ep(9), user({ subscription: { plan: 'annual', status: 'active' } })).reason).toBe('subscription');
    expect(decideAccess(ep(9), user({ subscription: { plan: 'annual', status: 'canceled' } })).allowed).toBe(false);
  });
  it('episode and season entitlements unlock', () => {
    expect(decideAccess(ep(5), user({ unlockedEpisodeIds: ['e5'] })).reason).toBe('episode-unlock');
    expect(decideAccess(ep(5), user({ unlockedSeriesIds: ['s1'] })).reason).toBe('season-unlock');
  });
  it('free-episode count is configurable', () => {
    expect(decideAccess({ ...ep(4), access: 'premium' }, null, { freeEpisodesPerSeries: 5 }).allowed).toBe(true);
  });
  it('annual plan savings computed from config', () => {
    expect(annualSavingsPercent(DEFAULT_MONETIZATION)).toBe(27);
  });
});
