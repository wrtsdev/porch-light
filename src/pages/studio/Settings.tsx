import { useEffect, useState } from 'react';
import type { MonetizationConfig } from '../../../shared/types';
import type { AuditEntry, VideoServiceInfo } from '../../lib/api';
import { errMsg, useApp } from '../../lib/store';
import { Button, Field, Pill, inputCls } from '../../components/ui';

function VideoServiceCard({ isAdmin }: { isAdmin: boolean }) {
  const { api, toast } = useApp();
  const [info, setInfo] = useState<VideoServiceInfo | null>(null);
  const [form, setForm] = useState({ libraryId: '', cdnHostname: '', apiKey: '', tokenKey: '' });
  const [result, setResult] = useState<string>('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api
      .getVideoService()
      .then((v) => {
        setInfo(v);
        setForm((f) => ({ ...f, libraryId: v.libraryId, cdnHostname: v.cdnHostname }));
      })
      .catch(() => undefined);
  }, [api]);

  if (api.mode === 'local') {
    return (
      <section className="rounded-2xl border border-line p-5 lg:col-span-2">
        <h2 className="font-display text-xl">Video service</h2>
        <p className="mt-1 text-sm text-mute">Bunny Stream is set up on the live site. This demo preview plays a bundled clip instead.</p>
      </section>
    );
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const v = await api.saveVideoService(form);
      setInfo(v);
      setForm((f) => ({ ...f, apiKey: '', tokenKey: '' }));
      toast(v.provider === 'bunny' ? 'Video service connected' : 'Saved — still missing a field');
    } catch (x) {
      toast(errMsg(x), 'err');
    } finally {
      setBusy(false);
    }
  }
  async function test() {
    setBusy(true);
    setResult('Testing…');
    try {
      const r = await api.testVideoService();
      const play = !r.playback.checked
        ? 'Upload a video to check streaming.'
        : r.playback.ok
          ? `Streaming works (checked "${r.playback.title}").`
          : `Streaming check failed${r.playback.status ? ` (HTTP ${r.playback.status})` : ''}. ${r.tokenAuth ? 'Check the token authentication key.' : 'Check the CDN hostname.'}`;
      setResult(`Connected to library: ${r.videoCount} video(s). ${play}`);
    } catch (x) {
      setResult(errMsg(x));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-line p-5 lg:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl">Video service — Bunny Stream</h2>
        {info && <Pill tone={info.provider === 'bunny' ? 'amber' : 'warn'}>{info.provider === 'bunny' ? `Connected${info.tokenAuth ? ' · signed links on' : ' · signed links off'}` : 'Not set up'}</Pill>}
      </div>
      <p className="mb-4 mt-1 text-sm text-mute">
        From your Bunny dashboard: Stream → your library → API. Keys are stored on the server and never sent back to the browser. Leave a key blank to keep the saved one.
      </p>
      {info?.fromEnvironment ? (
        <p className="text-sm text-mute">Configured by server environment variables.</p>
      ) : (
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={save}>
          <Field label="Video library ID">
            <input className={inputCls} inputMode="numeric" value={form.libraryId} onChange={(e) => setForm({ ...form, libraryId: e.target.value })} placeholder="e.g. 123456" />
          </Field>
          <Field label="CDN hostname">
            <input className={inputCls} value={form.cdnHostname} onChange={(e) => setForm({ ...form, cdnHostname: e.target.value })} placeholder="vz-xxxxxxxx-xxx.b-cdn.net" />
          </Field>
          <Field label={`API key${info?.hasApiKey ? ' (saved)' : ''}`}>
            <input className={inputCls} type="password" autoComplete="off" value={form.apiKey} onChange={(e) => setForm({ ...form, apiKey: e.target.value })} placeholder={info?.hasApiKey ? '••••••••' : 'Stream library API key'} />
          </Field>
          <Field label={`Token authentication key${info?.tokenAuth ? ' (saved)' : ''}`} hint="Optional, from Security → Token authentication. Turns on signed, expiring links.">
            <input className={inputCls} type="password" autoComplete="off" value={form.tokenKey} onChange={(e) => setForm({ ...form, tokenKey: e.target.value })} placeholder={info?.tokenAuth ? '••••••••' : 'Optional'} />
          </Field>
          <div className="flex flex-wrap gap-2 sm:col-span-2">
            <Button type="submit" disabled={!isAdmin || busy}>
              {isAdmin ? 'Save' : 'Admin role required'}
            </Button>
            <Button type="button" variant="outline" disabled={busy || info?.provider !== 'bunny'} onClick={test}>
              Test connection
            </Button>
          </div>
        </form>
      )}
      {result && (
        <p className="mt-3 text-sm" role="status">
          {result}
        </p>
      )}
    </section>
  );
}

export default function Settings() {
  const { api, config, reload, toast, user } = useApp();
  const [c, setC] = useState<MonetizationConfig>(config);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  useEffect(() => setC(config), [config]);
  useEffect(() => {
    api.listAudit().then(setAudit).catch(() => undefined);
  }, [api]);
  const isAdmin = user?.roles.includes('admin');

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <VideoServiceCard isAdmin={!!isAdmin} />
      <section className="rounded-2xl border border-line p-5">
        <h2 className="font-display text-xl">Monetization engine</h2>
        <p className="mb-4 mt-1 text-sm text-mute">
          Test assumptions, not approved commercial pricing. Transactions are simulated. Stripe, Apple IAP, Google Play Billing and RevenueCat adapters are planned.
        </p>
        <form
          className="grid grid-cols-2 gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api.updateConfig(c);
              await reload();
              toast('Monetization settings saved');
            } catch (x) {
              toast(errMsg(x), 'err');
            }
          }}
        >
          <Field label="Free episodes per series">
            <input type="number" min={0} max={20} className={inputCls} value={c.freeEpisodesPerSeries} onChange={(e) => setC({ ...c, freeEpisodesPerSeries: Number(e.target.value) })} />
          </Field>
          <Field label="Default episode price (credits)">
            <input type="number" min={0} className={inputCls} value={c.defaultEpisodeCredits} onChange={(e) => setC({ ...c, defaultEpisodeCredits: Number(e.target.value) })} />
          </Field>
          <Field label="Monthly price (USD)">
            <input type="number" min={0} step="0.01" className={inputCls} value={c.monthlyPriceUsd} onChange={(e) => setC({ ...c, monthlyPriceUsd: Number(e.target.value) })} />
          </Field>
          <Field label="Annual price (USD)">
            <input type="number" min={0} step="0.01" className={inputCls} value={c.annualPriceUsd} onChange={(e) => setC({ ...c, annualPriceUsd: Number(e.target.value) })} />
          </Field>
          <Field label="Referral reward (credits)">
            <input type="number" min={0} className={inputCls} value={c.referralRewardCredits} onChange={(e) => setC({ ...c, referralRewardCredits: Number(e.target.value) })} />
          </Field>
          <label className="mt-6 flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-amber" checked={c.adSupportedUnlocks} onChange={(e) => setC({ ...c, adSupportedUnlocks: e.target.checked })} /> Ad-supported unlocks
          </label>
          <label className="col-span-2 flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-amber" checked={c.pricingIsProvisional} onChange={(e) => setC({ ...c, pricingIsProvisional: e.target.checked })} /> Pricing is provisional (shows disclaimer to viewers)
          </label>
          <div className="col-span-2 flex justify-end">
            <Button type="submit" disabled={!isAdmin}>
              {isAdmin ? 'Save settings' : 'Admin role required'}
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-2xl border border-line p-5">
        <h2 className="font-display text-xl">Environment</h2>
        <ul className="mt-3 space-y-2 text-sm">
          <li className="flex justify-between">
            <span className="text-mute">API mode</span> <Pill tone={api.mode === 'local' ? 'warn' : 'amber'}>{api.mode === 'local' ? 'Demo (browser only)' : 'REST API'}</Pill>
          </li>
          <li className="flex justify-between">
            <span className="text-mute">Payments</span> <Pill tone="warn">Simulated</Pill>
          </li>
          <li className="flex justify-between">
            <span className="text-mute">AI providers</span> <Pill>Manual import only</Pill>
          </li>
          <li className="flex justify-between">
            <span className="text-mute">Video delivery</span> <Pill>{api.mode === 'local' ? 'Bundled demo + IndexedDB' : 'See Video service'}</Pill>
          </li>
          <li className="flex justify-between">
            <span className="text-mute">Public deployment</span> <Pill tone="warn">Not published</Pill>
          </li>
        </ul>
        <h3 className="mb-2 mt-6 font-semibold">Audit log</h3>
        {audit.length === 0 ? (
          <p className="text-sm text-mute">No administrative changes recorded yet.</p>
        ) : (
          <ul className="max-h-72 space-y-1 overflow-y-auto text-xs">
            {audit.slice(0, 100).map((a) => (
              <li key={a.id} className="flex justify-between gap-2 border-b border-line py-1">
                <span className="truncate">
                  <b className="text-ink">{a.action}</b> · {a.target}
                </span>
                <span className="shrink-0 text-mute">
                  {a.actor} · {new Date(a.at).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
