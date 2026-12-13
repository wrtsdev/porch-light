import type { AnalyticsEvent, ProductionExpense } from './types.js';

/**
 * SAMPLE executive metrics — illustrative only, NOT business results.
 * The dashboard shows these until live analytics replace them.
 */
export const SAMPLE_METRICS = {
  isSample: true as const,
  registeredUsers: 1240,
  activeViewers: 486,
  dau: 212,
  mau: 958,
  newSubscribers30d: 64,
  subscriptionConversionRate: 0.067,
  cacUsd: 2.85,
  arpuUsd: 1.92,
  mrrUsd: 1534,
  churnMonthly: 0.081,
  viewingHours30d: 3110,
  episodeCompletionRate: 0.74,
  freeToPaidConversion: 0.052,
  ltvUsd: 23.7,
  seriesRetentionByEpisode: [100, 88, 79, 61, 55, 51, 47, 44, 42, 40], // % of ep-1 viewers reaching ep N
  mrrTrend: [210, 380, 520, 690, 910, 1180, 1534],
  revenueBySeries: [{ series: 'Chasing the Light', usd: 2310 }],
};

export interface LiveMetrics {
  events: number;
  sessions: number;
  plays: number;
  completions: number;
  completionRate: number;
  paywallViews: number;
  unlocks: number;
  subscribes: number;
  paywallConversion: number;
  signUps: number;
  emailCaptures: number;
  bySource: Record<string, number>;
}

/** Compute real metrics from tracked events in this environment. */
export function computeLiveMetrics(events: AnalyticsEvent[]): LiveMetrics {
  const count = (n: string) => events.filter((e) => e.name === n).length;
  const plays = count('episode_start');
  const completions = count('episode_complete');
  const paywallViews = count('paywall_view');
  const unlocks = count('episode_unlock') + count('season_unlock') + count('ad_unlock');
  const subscribes = events.filter((e) => e.name === 'purchase_completed' && e.props?.kind === 'subscription').length;
  const bySource: Record<string, number> = {};
  for (const e of events) {
    if (e.name !== 'app_open') continue;
    const src = e.utm?.utm_source ?? 'direct';
    bySource[src] = (bySource[src] ?? 0) + 1;
  }
  return {
    events: events.length,
    sessions: new Set(events.map((e) => e.sessionId)).size,
    plays,
    completions,
    completionRate: plays ? completions / plays : 0,
    paywallViews,
    unlocks,
    subscribes,
    paywallConversion: paywallViews ? (unlocks + subscribes) / paywallViews : 0,
    signUps: count('sign_up'),
    emailCaptures: count('email_capture'),
    bySource,
  };
}

/**
 * Pilot validation gate from the Starter Kit (internal hypotheses, not
 * industry benchmarks): Ep 1 completion >= 50%; >= 30% of Ep 1 starters start
 * Ep 2; >= 5% of engaged viewers click a paid-intent CTA.
 */
export function pilotGate(events: AnalyticsEvent[]) {
  const sessionsWhere = (pred: (e: AnalyticsEvent) => boolean) => new Set(events.filter(pred).map((e) => e.sessionId));
  const ep1Start = sessionsWhere((e) => e.name === 'episode_start' && e.props?.number === 1);
  const ep1Done = sessionsWhere((e) => e.name === 'episode_complete' && e.props?.number === 1);
  const ep2Start = sessionsWhere((e) => e.name === 'episode_start' && e.props?.number === 2);
  const engaged = sessionsWhere((e) => e.name === 'episode_start');
  const paidIntent = sessionsWhere((e) => e.name === 'paid_intent_click');
  const rate = (a: Set<string>, b: Set<string>) => (b.size ? [...a].filter((x) => b.has(x)).length / b.size : 0);
  const checks = [
    { label: 'Episode 1 completion', value: rate(ep1Done, ep1Start), target: 0.5, n: ep1Start.size },
    { label: 'Ep 1 starters who start Ep 2', value: rate(ep2Start, ep1Start), target: 0.3, n: ep1Start.size },
    { label: 'Engaged viewers clicking paid-intent CTA', value: rate(paidIntent, engaged), target: 0.05, n: engaged.size },
  ];
  return checks.map((c) => ({ ...c, pass: c.n > 0 && c.value >= c.target }));
}

export interface CostRollup {
  totalUsd: number;
  credits: number;
  hours: number;
  byEpisode: Record<string, number>;
  byCategory: Record<string, number>;
  marketingUsd: number;
  regenerationUsd: number;
}

export function rollupCosts(expenses: ProductionExpense[], seriesId?: string): CostRollup {
  const list = expenses.filter((e) => !seriesId || e.seriesId === seriesId);
  const r: CostRollup = { totalUsd: 0, credits: 0, hours: 0, byEpisode: {}, byCategory: {}, marketingUsd: 0, regenerationUsd: 0 };
  for (const e of list) {
    r.totalUsd += e.amountUsd;
    r.credits += e.credits ?? 0;
    r.hours += e.hours ?? 0;
    r.byCategory[e.category] = (r.byCategory[e.category] ?? 0) + e.amountUsd;
    if (e.episodeId) r.byEpisode[e.episodeId] = (r.byEpisode[e.episodeId] ?? 0) + e.amountUsd;
    if (e.category === 'marketing') r.marketingUsd += e.amountUsd;
    if (e.category === 'regeneration') r.regenerationUsd += e.amountUsd;
  }
  return r;
}

/** Return on production investment: (revenue − cost) / cost. */
export function roi(revenueUsd: number, costUsd: number) {
  return costUsd > 0 ? (revenueUsd - costUsd) / costUsd : 0;
}
