import { useMemo, useState } from 'react';
import { SAMPLE_METRICS, rollupCosts, roi } from '../../../shared/metrics';
import type { ProductionExpense } from '../../../shared/types';
import { uid } from '../../lib/api';
import { useApp } from '../../lib/store';
import { Button, Field, Icon, Modal, Pill, SampleDataBanner, inputCls } from '../../components/ui';
import { useResource } from './useResource';

const CATS: ProductionExpense['category'][] = ['generation-credits', 'regeneration', 'voice', 'editing-hours', 'marketing', 'music', 'other'];
const usd = (n: number) => `$${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function Economics() {
  const { series, episodes, toast } = useApp();
  const exp = useResource('expenses');
  const [sid, setSid] = useState(series[0]?.id ?? '');
  const [edit, setEdit] = useState<ProductionExpense | null>(null);
  const r = useMemo(() => rollupCosts(exp.items, sid), [exp.items, sid]);
  const producedEps = Object.keys(r.byEpisode).length;
  const revenue = SAMPLE_METRICS.revenueBySeries[0]?.usd ?? 0;
  const anySample = exp.items.some((e) => e.sample);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl">Production economics</h2>
        <div className="flex gap-2">
          <select className={`${inputCls} w-auto`} value={sid} onChange={(e) => setSid(e.target.value)} aria-label="Series">
            {series.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <Button
            onClick={() =>
              setEdit({ id: uid('exp'), seriesId: sid, episodeId: null, category: 'generation-credits', description: '', amountUsd: 0, date: new Date().toISOString().slice(0, 10), sample: false })
            }
          >
            <Icon name="plus" className="h-4 w-4" /> Expense
          </Button>
        </div>
      </div>
      {anySample && <SampleDataBanner>Entries marked ILLUSTRATIVE are estimates for testing the cost model. No AI generation credits have been spent. Delete them once real costs are logged.</SampleDataBanner>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Series cost', usd(r.totalUsd)],
          ['AI credits consumed', r.credits.toLocaleString()],
          ['Production hours', String(r.hours)],
          ['Avg cost / episode', producedEps ? usd((r.totalUsd - r.marketingUsd) / producedEps) : '—'],
          ['Regeneration & revisions', usd(r.regenerationUsd)],
          ['Marketing spend', usd(r.marketingUsd)],
          ['Revenue (sample)', usd(revenue)],
          ['Series profitability (sample)', `${usd(revenue - r.totalUsd)} · ROI ${(roi(revenue, r.totalUsd) * 100).toFixed(0)}%`],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl border border-line bg-panel/40 p-4">
            <p className="text-xs uppercase tracking-wider text-mute">{l}</p>
            <p className="mt-1 font-display text-xl">{v}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-line p-4">
          <h3 className="mb-3 font-semibold">Cost per episode</h3>
          {Object.keys(r.byEpisode).length === 0 ? (
            <p className="text-sm text-mute">No episode costs logged.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {Object.entries(r.byEpisode).map(([id, v]) => {
                const ep = episodes.find((e) => e.id === id);
                return (
                  <li key={id} className="flex justify-between">
                    <span>
                      Ep {ep?.number} · {ep?.title}
                    </span>
                    <b>{usd(v)}</b>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="rounded-2xl border border-line p-4">
          <h3 className="mb-3 font-semibold">By category</h3>
          <ul className="space-y-2 text-sm">
            {Object.entries(r.byCategory).map(([k, v]) => (
              <li key={k}>
                <div className="flex justify-between">
                  <span>{k}</span>
                  <b>{usd(v)}</b>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-white/5">
                  <div className="h-1.5 rounded-full bg-amber" style={{ width: `${(v / Math.max(1, r.totalUsd)) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-white/5 text-left text-xs uppercase tracking-wider text-mute">
            <tr>
              <th className="p-3">Date</th>
              <th className="p-3">Description</th>
              <th className="p-3">Category</th>
              <th className="p-3 text-right">USD</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {exp.items
              .filter((e) => e.seriesId === sid)
              .map((e) => (
                <tr key={e.id}>
                  <td className="p-3 text-mute">{e.date}</td>
                  <td className="p-3">
                    {e.description} {e.sample && <Pill tone="warn">sample</Pill>}
                  </td>
                  <td className="p-3 text-mute">{e.category}</td>
                  <td className="p-3 text-right">{usd(e.amountUsd)}</td>
                  <td className="p-3 text-right">
                    <button className="text-xs text-mute hover:text-gold" onClick={() => setEdit(structuredClone(e))}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title="Expense">
        {edit && (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!edit.description.trim() || edit.amountUsd < 0) return toast('Description and a non-negative amount are required', 'err');
              if (await exp.save(edit)) setEdit(null);
            }}
          >
            <Field label="Description">
              <input className={inputCls} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Category">
                <select className={inputCls} value={edit.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as ProductionExpense['category'] })}>
                  {CATS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label="Episode">
                <select className={inputCls} value={edit.episodeId ?? ''} onChange={(e) => setEdit({ ...edit, episodeId: e.target.value || null })}>
                  <option value="">Series-level</option>
                  {episodes
                    .filter((x) => x.seriesId === edit.seriesId)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        Ep {x.number}
                      </option>
                    ))}
                </select>
              </Field>
              <Field label="Amount (USD)">
                <input type="number" step="0.01" min={0} className={inputCls} value={edit.amountUsd} onChange={(e) => setEdit({ ...edit, amountUsd: Number(e.target.value) })} />
              </Field>
              <Field label="Date">
                <input type="date" className={inputCls} value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} />
              </Field>
              <Field label="AI credits">
                <input type="number" min={0} className={inputCls} value={edit.credits ?? 0} onChange={(e) => setEdit({ ...edit, credits: Number(e.target.value) })} />
              </Field>
              <Field label="Hours">
                <input type="number" min={0} step="0.25" className={inputCls} value={edit.hours ?? 0} onChange={(e) => setEdit({ ...edit, hours: Number(e.target.value) })} />
              </Field>
            </div>
            <div className="flex justify-between">
              {exp.items.some((x) => x.id === edit.id) ? (
                <Button type="button" variant="danger" onClick={async () => { await exp.remove(edit.id); setEdit(null); }}>
                  Delete
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit">Save</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
