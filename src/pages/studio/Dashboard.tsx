import { useEffect, useMemo, useState } from 'react';
import { SAMPLE_METRICS, computeLiveMetrics, pilotGate, rollupCosts, roi } from '../../../shared/metrics';
import type { AnalyticsEvent } from '../../../shared/types';
import { useApp } from '../../lib/store';
import { SampleDataBanner } from '../../components/ui';
import { useResource } from './useResource';

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const usd = (n: number) => `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-panel/50 p-4">
      <p className="text-xs uppercase tracking-wider text-mute">{label}</p>
      <p className="mt-1 font-display text-2xl text-ink">{value}</p>
      {sub && <p className="text-[11px] text-mute">{sub}</p>}
    </div>
  );
}

function Bars({ values, labels, unit = '' }: { values: number[]; labels: string[]; unit?: string }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex h-40 items-end gap-1.5" role="img" aria-label={labels.map((l, i) => `${l}: ${values[i]}${unit}`).join(', ')}>
      {values.map((v, i) => (
        <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
          <span className="text-[10px] text-mute">{v}{unit}</span>
          <div className="flex w-full flex-1 items-end">
            <div className="w-full rounded-t-md bg-amber/80" style={{ height: `${(v / max) * 100}%` }} />
          </div>
          <span className="text-[10px] text-mute">{labels[i]}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { api } = useApp();
  const [events, setEvents] = useState<AnalyticsEvent[]>([]);
  const expenses = useResource('expenses');
  useEffect(() => {
    api.listEvents().then(setEvents).catch(() => undefined);
  }, [api]);
  const live = useMemo(() => computeLiveMetrics(events), [events]);
  const costs = useMemo(() => rollupCosts(expenses.items), [expenses.items]);
  const gate = useMemo(() => pilotGate(events), [events]);
  const m = SAMPLE_METRICS;
  const sampleRevenue = m.revenueBySeries[0].usd;

  return (
    <div className="space-y-8">
      <section>
        <h2 className="mb-1 font-display text-2xl">Executive dashboard</h2>
        <SampleDataBanner />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile label="Registered users" value={m.registeredUsers.toLocaleString()} sub="sample" />
          <Tile label="Active viewers" value={m.activeViewers.toLocaleString()} sub="sample · 30d" />
          <Tile label="DAU / MAU" value={`${m.dau} / ${m.mau}`} sub={`stickiness ${pct(m.dau / m.mau)} · sample`} />
          <Tile label="New subscribers" value={String(m.newSubscribers30d)} sub="sample · 30d" />
          <Tile label="Sub conversion" value={pct(m.subscriptionConversionRate)} sub="sample" />
          <Tile label="Free → paid" value={pct(m.freeToPaidConversion)} sub="sample" />
          <Tile label="MRR" value={usd(m.mrrUsd)} sub="sample" />
          <Tile label="Monthly churn" value={pct(m.churnMonthly)} sub="sample" />
          <Tile label="CAC" value={usd(m.cacUsd)} sub="sample" />
          <Tile label="ARPU" value={usd(m.arpuUsd)} sub="sample · monthly" />
          <Tile label="Customer LTV" value={usd(m.ltvUsd)} sub="sample" />
          <Tile label="Viewing hours" value={m.viewingHours30d.toLocaleString()} sub="sample · 30d" />
        </div>
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-line p-4">
            <p className="mb-3 text-sm text-mute">MRR trend (sample, USD)</p>
            <Bars values={m.mrrTrend} labels={['M1', 'M2', 'M3', 'M4', 'M5', 'M6', 'M7']} />
          </div>
          <div className="rounded-2xl border border-line p-4">
            <p className="mb-3 text-sm text-mute">Series retention — Chasing the Light (sample, % of Ep 1 viewers)</p>
            <Bars values={m.seriesRetentionByEpisode} labels={m.seriesRetentionByEpisode.map((_, i) => `E${i + 1}`)} unit="%" />
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile label="Revenue · CTL" value={usd(sampleRevenue)} sub="sample" />
          <Tile label="Production cost · CTL" value={usd(costs.totalUsd)} sub="from Economics (sample entries)" />
          <Tile label="Return on production" value={pct(roi(sampleRevenue, costs.totalUsd))} sub="sample revenue ÷ recorded cost" />
          <Tile label="Episode completion" value={pct(m.episodeCompletionRate)} sub="sample" />
        </div>
      </section>

      <section>
        <h2 className="mb-1 font-display text-2xl">Pilot validation gate</h2>
        <p className="mb-3 text-sm text-mute">Starter Kit thresholds — internal hypotheses, not industry benchmarks. Computed from live events; fund the rest of the season only after these pass with real audiences.</p>
        <div className="grid gap-3 md:grid-cols-3">
          {gate.map((g) => (
            <div key={g.label} className={`rounded-2xl border p-4 ${g.pass ? 'border-emerald-400/40 bg-emerald-400/5' : 'border-line'}`}>
              <p className="text-xs uppercase tracking-wider text-mute">{g.label}</p>
              <p className="mt-1 font-display text-2xl">{g.n ? pct(g.value) : '—'}</p>
              <p className="text-[11px] text-mute">
                target ≥ {pct(g.target)} · {g.n} sessions · {g.n === 0 ? 'no data' : g.pass ? 'passing' : 'below target'}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 font-display text-2xl">Live event tracking</h2>
        <p className="mb-3 text-sm text-mute">
          Real events recorded {api.mode === 'local' ? 'in this browser (demo mode)' : 'by this environment'}. These replace sample figures as real customers arrive.
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Tile label="Events" value={String(live.events)} />
          <Tile label="Sessions" value={String(live.sessions)} />
          <Tile label="Plays" value={String(live.plays)} />
          <Tile label="Completion rate" value={pct(live.completionRate)} sub={`${live.completions} completions`} />
          <Tile label="Paywall views" value={String(live.paywallViews)} />
          <Tile label="Unlocks + subs" value={String(live.unlocks + live.subscribes)} sub={`conv ${pct(live.paywallConversion)}`} />
          <Tile label="Sign-ups" value={String(live.signUps)} />
          <Tile label="Email captures" value={String(live.emailCaptures)} />
        </div>
        <div className="mt-3 rounded-2xl border border-line p-4 text-sm">
          <p className="mb-2 text-mute">App opens by traffic source (UTM attribution)</p>
          {Object.keys(live.bySource).length === 0 ? (
            <p className="text-mute">No data yet.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {Object.entries(live.bySource).map(([k, v]) => (
                <li key={k} className="rounded-full bg-white/5 px-3 py-1">
                  {k}: <b>{v}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
