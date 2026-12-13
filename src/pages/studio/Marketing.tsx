import { useState } from 'react';
import type { Campaign, PromoCode } from '../../../shared/types';
import { uid } from '../../lib/api';
import { buildUtmUrl } from '../../lib/analytics';
import { useApp } from '../../lib/store';
import { Button, Field, Icon, Modal, Pill, inputCls } from '../../components/ui';
import { useResource } from './useResource';

const FUNNEL = [
  { stage: 'Entertain the masses', items: ['Social trailers', 'Character-driven clips', 'Cinematic teasers', 'Viral scenes', 'Free episodes 1–3'] },
  { stage: 'Educate the interested', items: ['Series landing page (SEO + JSON-LD)', 'Character bios', 'Behind-the-scenes', 'Release announcements + email capture'] },
  { stage: 'Sell to the committed', items: ['Premium unlocks', 'Subscriptions', 'Full-season access', 'Promo codes', 'Referral rewards'] },
];

export default function Marketing() {
  const { series, toast } = useApp();
  const campaigns = useResource('campaigns');
  const promos = useResource('promos');
  const [edit, setEdit] = useState<Campaign | null>(null);
  const [promo, setPromo] = useState<PromoCode | null>(null);
  const origin = typeof location !== 'undefined' && location.protocol.startsWith('http') ? location.origin : 'https://porchlight.example';

  const linkFor = (c: Campaign) => {
    const s = series.find((x) => x.id === c.landingSeriesId);
    return buildUtmUrl(`${origin}/series/${s?.slug ?? ''}`, { source: c.utmSource, medium: c.utmMedium, campaign: c.utmCampaign });
  };

  return (
    <div className="space-y-6">
      <h2 className="font-display text-2xl">Marketing & acquisition</h2>
      <div className="grid gap-3 md:grid-cols-3">
        {FUNNEL.map((f, i) => (
          <div key={f.stage} className="rounded-2xl border border-line bg-panel/40 p-4">
            <p className="text-xs text-amber">Stage {i + 1}</p>
            <p className="font-display text-lg">{f.stage}</p>
            <ul className="mt-2 space-y-1 text-sm text-mute">
              {f.items.map((x) => (
                <li key={x}>· {x}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">Campaigns & UTM links</h3>
          <Button
            size="sm"
            onClick={() => setEdit({ id: uid('cmp'), name: '', channel: '', utmSource: '', utmMedium: 'social', utmCampaign: '', landingSeriesId: series[0]?.id ?? null, budgetUsd: 0, status: 'draft' })}
          >
            <Icon name="plus" className="h-4 w-4" /> Campaign
          </Button>
        </div>
        <div className="space-y-2">
          {campaigns.items.map((c) => (
            <div key={c.id} className="rounded-2xl border border-line p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-medium">
                  {c.name} <span className="text-xs text-mute">· {c.channel} · budget ${c.budgetUsd}</span>
                </p>
                <div className="flex items-center gap-2">
                  <Pill tone={c.status === 'active' ? 'amber' : 'default'}>{c.status}</Pill>
                  <button className="text-xs text-mute hover:text-gold" onClick={() => setEdit(structuredClone(c))}>
                    Edit
                  </button>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-night px-2 py-1 text-xs text-mute">{linkFor(c)}</code>
                <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard?.writeText(linkFor(c)); toast('Tracking link copied'); }}>
                  Copy
                </Button>
              </div>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-mute">Campaign spend is never executed from StudioOS. Status changes are record-keeping only.</p>
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">Promo codes</h3>
          <Button size="sm" variant="outline" onClick={() => setPromo({ code: '', credits: 50, description: '', active: true })}>
            <Icon name="plus" className="h-4 w-4" /> Code
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {promos.items.map((p) => (
            <button key={p.code} onClick={() => setPromo(structuredClone(p))} className="rounded-2xl border border-line px-4 py-2 text-left text-sm hover:border-amber/40">
              <b className="text-gold">{p.code}</b> · {p.credits} cr {!p.active && <Pill>inactive</Pill>}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-dashed border-line p-4 text-sm text-mute">
        <p className="font-semibold text-ink">Integrations roadmap</p>
        <p className="mt-1">
          CRM / Marblism and email-service sync are planned behind <code>server/providers.ts</code>. Today, email captures and attribution are stored as first-party events only. Referral tracking is live: each account has a code that credits both sides on sign-up.
        </p>
      </section>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.name || 'New campaign'}>
        {edit && (
          <form
            className="grid grid-cols-2 gap-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
              if (!edit.name || !edit.utmSource || !edit.utmCampaign) return toast('Name, source and campaign are required', 'err');
              if (await campaigns.save({ ...edit, utmSource: clean(edit.utmSource), utmMedium: clean(edit.utmMedium), utmCampaign: clean(edit.utmCampaign) })) setEdit(null);
            }}
          >
            <div className="col-span-2">
              <Field label="Name">
                <input className={inputCls} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
              </Field>
            </div>
            <Field label="Channel">
              <input className={inputCls} value={edit.channel} onChange={(e) => setEdit({ ...edit, channel: e.target.value })} />
            </Field>
            <Field label="Budget (USD)">
              <input type="number" min={0} className={inputCls} value={edit.budgetUsd} onChange={(e) => setEdit({ ...edit, budgetUsd: Number(e.target.value) })} />
            </Field>
            <Field label="utm_source">
              <input className={inputCls} value={edit.utmSource} onChange={(e) => setEdit({ ...edit, utmSource: e.target.value })} />
            </Field>
            <Field label="utm_medium">
              <input className={inputCls} value={edit.utmMedium} onChange={(e) => setEdit({ ...edit, utmMedium: e.target.value })} />
            </Field>
            <Field label="utm_campaign">
              <input className={inputCls} value={edit.utmCampaign} onChange={(e) => setEdit({ ...edit, utmCampaign: e.target.value })} />
            </Field>
            <Field label="Status">
              <select className={inputCls} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as Campaign['status'] })}>
                <option>draft</option>
                <option>active</option>
                <option>ended</option>
              </select>
            </Field>
            <div className="col-span-2 flex justify-between">
              {campaigns.items.some((c) => c.id === edit.id) ? (
                <Button type="button" variant="danger" onClick={async () => { await campaigns.remove(edit.id); setEdit(null); }}>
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

      <Modal open={!!promo} onClose={() => setPromo(null)} title={promo?.code || 'New promo code'}>
        {promo && (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              const code = promo.code.trim().toUpperCase();
              if (!/^[A-Z0-9]{4,20}$/.test(code)) return toast('Code must be 4–20 letters/numbers', 'err');
              if (await promos.save({ ...promo, code })) setPromo(null);
            }}
          >
            <Field label="Code">
              <input className={inputCls} value={promo.code} onChange={(e) => setPromo({ ...promo, code: e.target.value })} />
            </Field>
            <Field label="Credits granted">
              <input type="number" min={1} max={10000} className={inputCls} value={promo.credits} onChange={(e) => setPromo({ ...promo, credits: Number(e.target.value) })} />
            </Field>
            <Field label="Description">
              <input className={inputCls} value={promo.description} onChange={(e) => setPromo({ ...promo, description: e.target.value })} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="accent-amber" checked={promo.active} onChange={(e) => setPromo({ ...promo, active: e.target.checked })} /> Active
            </label>
            <div className="flex justify-end">
              <Button type="submit">Save</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
