import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { annualSavingsPercent, formatUsd } from '../../shared/monetization';
import type { Transaction } from '../../shared/types';
import { errMsg, useApp } from '../lib/store';
import { useSeo } from '../lib/seo';
import { AuthForm, SeriesCard } from '../components/Shell';
import { Button, Icon, Pill, inputCls } from '../components/ui';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-3xl border border-line bg-panel/40 p-5" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} className="mb-4 font-display text-xl">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-mute">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1 h-5 w-9 cursor-pointer accent-amber" />
    </label>
  );
}

export default function Profile() {
  const { user, api, reload, toast, series, episodes, progress, watchlist, config } = useApp();
  const [tx, setTx] = useState<Transaction[]>([]);
  const [promo, setPromo] = useState('');
  const [name, setName] = useState('');
  const loc = useLocation();
  useSeo('Your profile — Porch Light', 'Manage your Porch Light account.');

  useEffect(() => {
    if (user) {
      setName(user.displayName);
      api.listTransactions().then(setTx).catch(() => undefined);
    }
  }, [user, api]);

  useEffect(() => {
    if (loc.hash) setTimeout(() => document.getElementById(loc.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 100);
  }, [loc.hash, user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-md py-8">
        <h1 className="mb-2 font-display text-3xl">Welcome to Porch Light</h1>
        <p className="mb-6 text-sm text-mute">Sign in to save your place, build your list and unlock premium episodes.</p>
        <AuthForm />
      </div>
    );
  }

  async function run(fn: () => Promise<unknown>, msg: string) {
    try {
      await fn();
      await reload();
      setTx(await api.listTransactions());
      toast(msg);
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  }

  const history = [...progress].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const subActive = user.subscription.status === 'active';

  function exportData() {
    const blob = new Blob([JSON.stringify({ profile: user, progress, watchlist, transactions: tx }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'porchlight-my-data.json';
    a.click();
  }

  return (
    <div className="fade-in space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">{user.displayName}</h1>
          <p className="text-sm text-mute">{user.email}</p>
        </div>
        <div className="flex gap-2">
          {user.roles.includes('admin') && (
            <Link to="/studio">
              <Button variant="outline">Open StudioOS</Button>
            </Link>
          )}
          <Button variant="ghost" onClick={() => run(() => api.signOut(), 'Signed out')}>
            Sign out
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section id="plans" title="Subscription">
          <p className="mb-3 text-sm">
            Status:{' '}
            {subActive ? (
              <Pill tone="amber">
                Premium · {user.subscription.plan} · renews {new Date(user.subscription.renewsAt!).toLocaleDateString()}
              </Pill>
            ) : user.subscription.status === 'canceled' ? (
              <Pill tone="warn">Canceled</Pill>
            ) : (
              <Pill>Free</Pill>
            )}
          </p>
          {subActive ? (
            <Button variant="danger" size="sm" onClick={() => run(() => api.cancelSubscription(), 'Subscription canceled (simulated)')}>
              Cancel subscription
            </Button>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <button onClick={() => run(() => api.subscribe('monthly'), 'Subscribed (simulated)')} className="rounded-2xl border border-line p-4 text-left hover:border-amber/50">
                <p className="text-sm text-mute">Monthly</p>
                <p className="font-display text-2xl text-gold">{formatUsd(config.monthlyPriceUsd)}</p>
              </button>
              <button onClick={() => run(() => api.subscribe('annual'), 'Subscribed (simulated)')} className="rounded-2xl border border-amber/40 p-4 text-left glow-amber">
                <p className="text-sm text-mute">Annual · save {annualSavingsPercent(config)}%</p>
                <p className="font-display text-2xl text-gold">{formatUsd(config.annualPriceUsd)}</p>
              </button>
            </div>
          )}
          <p className="mt-3 text-[11px] text-mute">Simulated billing — no real charges. Stripe / App Store / Google Play integration is planned.</p>
        </Section>

        <Section id="credits" title="Credits">
          <p className="flex items-center gap-2 text-3xl font-display text-gold">
            <Icon name="coin" className="h-7 w-7" /> {user.creditBalance}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            {config.creditPacks.map((p) => (
              <button key={p.id} onClick={() => run(() => api.buyCredits(p.id), `+${p.credits + p.bonus} credits (simulated)`)} className="rounded-2xl border border-line p-3 text-center hover:border-amber/50">
                <p className="font-semibold">{p.credits}</p>
                {p.bonus > 0 && <p className="text-[11px] text-gold">+{p.bonus} bonus</p>}
                <p className="mt-1 text-xs text-mute">{formatUsd(p.priceUsd)}</p>
              </button>
            ))}
          </div>
          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => api.redeemPromo(promo), 'Promo applied');
              setPromo('');
            }}
          >
            <input className={inputCls} placeholder="Promo code" value={promo} onChange={(e) => setPromo(e.target.value)} aria-label="Promo code" />
            <Button type="submit" variant="outline">
              Redeem
            </Button>
          </form>
          <p className="mt-3 text-sm text-mute">
            Your referral code: <b className="text-ink">{user.referralCode}</b> — friends who join with it give you both {config.referralRewardCredits} credits.
          </p>
          {api.mode === 'local' && <p className="mt-1 text-[11px] text-mute">Try promo code PORCHLIGHT.</p>}
        </Section>
      </div>

      <Section id="watchlist" title="My List">
        {watchlist.length === 0 ? (
          <p className="text-sm text-mute">Nothing saved yet. Tap “My List” on any series.</p>
        ) : (
          <div className="no-scrollbar -mx-2 flex gap-3 overflow-x-auto px-2">
            {watchlist
              .map((id) => series.find((s) => s.id === id))
              .filter(Boolean)
              .map((s) => (
                <SeriesCard key={s!.id} series={s!} />
              ))}
          </div>
        )}
      </Section>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section id="history" title="Viewing history">
          {history.length === 0 ? (
            <p className="text-sm text-mute">No viewing history yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {history.slice(0, 12).map((p) => {
                const e = episodes.find((x) => x.id === p.episodeId);
                const s = series.find((x) => x.id === p.seriesId);
                if (!e || !s) return null;
                return (
                  <li key={p.episodeId} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <Link to={`/watch/${e.id}`} className="min-w-0 truncate hover:text-gold">
                      {s.title} · Ep {e.number}
                    </Link>
                    <span className="shrink-0 text-xs text-mute">{p.completed ? 'Watched' : `${Math.round((p.positionSec / Math.max(1, p.durationSec)) * 100)}%`}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Section>

        <Section id="purchases" title="Purchase history">
          {tx.length === 0 ? (
            <p className="text-sm text-mute">No purchases yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {tx.slice(0, 15).map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate">{t.description}</span>
                    <span className="text-xs text-mute">{new Date(t.createdAt).toLocaleString()} · simulated</span>
                  </span>
                  <span className="shrink-0 text-right text-xs">
                    {t.amountUsd > 0 && <span className="block">{formatUsd(t.amountUsd)}</span>}
                    {t.credits !== 0 && <span className={t.credits > 0 ? 'text-emerald-300' : 'text-mute'}>{t.credits > 0 ? '+' : ''}{t.credits} cr</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Section id="account" title="Account & notifications">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => api.updateProfile({ displayName: name.trim().slice(0, 60) }), 'Profile updated');
            }}
          >
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} aria-label="Display name" />
            <Button type="submit" variant="outline">
              Save
            </Button>
          </form>
          <div className="mt-3 divide-y divide-line">
            <Toggle label="New episode alerts" checked={user.notificationPrefs.newEpisodes} onChange={(v) => run(() => api.updateProfile({ notificationPrefs: { ...user.notificationPrefs, newEpisodes: v } }), 'Saved')} />
            <Toggle label="Promotions & offers" checked={user.notificationPrefs.promotions} onChange={(v) => run(() => api.updateProfile({ notificationPrefs: { ...user.notificationPrefs, promotions: v } }), 'Saved')} />
            <Toggle label="Email notifications" checked={user.notificationPrefs.email} onChange={(v) => run(() => api.updateProfile({ notificationPrefs: { ...user.notificationPrefs, email: v } }), 'Saved')} />
          </div>
        </Section>

        <Section id="privacy" title="Privacy controls">
          <div className="divide-y divide-line">
            <Toggle label="Usage analytics" hint="Helps us improve. Turning off stops event tracking for your account." checked={user.privacy.analytics} onChange={(v) => run(() => api.updateProfile({ privacy: { ...user.privacy, analytics: v } }), 'Saved')} />
            <Toggle label="Personalized recommendations" checked={user.privacy.personalization} onChange={(v) => run(() => api.updateProfile({ privacy: { ...user.privacy, personalization: v } }), 'Saved')} />
            <Toggle label="Marketing emails" checked={user.privacy.marketingEmail} onChange={(v) => run(() => api.updateProfile({ privacy: { ...user.privacy, marketingEmail: v } }), 'Saved')} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={exportData}>
              Download my data
            </Button>
            <Button size="sm" variant="ghost" onClick={() => run(() => api.requestDeletion(), 'Deletion request recorded — processed manually in this prototype')}>
              Request account deletion
            </Button>
          </div>
        </Section>
      </div>

      {api.mode === 'local' && (
        <p className="text-center text-xs text-mute">
          Demo mode: everything is stored in this browser only.{' '}
          <button className="underline hover:text-gold" onClick={() => run(() => api.resetDemo(), 'Demo data reset')}>
            Reset demo data
          </button>
        </p>
      )}
    </div>
  );
}
