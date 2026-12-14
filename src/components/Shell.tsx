import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { annualSavingsPercent, formatUsd } from '../../shared/monetization';
import type { Series } from '../../shared/types';
import { errMsg, useApp } from '../lib/store';
import { DEMO_PASSWORD } from '../lib/localApi';
import { Button, Field, Icon, Modal, Pill, StatusBadge, inputCls } from './ui';
import { CoverArt } from './CoverArt';

export function Logo({ small }: { small?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className="relative inline-block h-6 w-6">
        <span className="absolute inset-0 rounded-full bg-amber/40 blur-md" />
        <svg viewBox="0 0 24 24" className="relative h-6 w-6" aria-hidden="true">
          <path d="M8 5h8l-1.5 5h-5z" fill="#f5b544" />
          <rect x="11" y="10" width="2" height="8" rx="1" fill="#f3ede2" />
          <rect x="6" y="18.5" width="12" height="1.6" rx=".8" fill="#f3ede2" />
        </svg>
      </span>
      <span className={`font-display tracking-wide text-ink ${small ? 'text-lg' : 'text-xl'}`}>
        Porch<span className="text-amber"> Light</span>
      </span>
    </span>
  );
}

const NAV = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/discover', label: 'Discover', icon: 'search' },
  { to: '/profile', label: 'Profile', icon: 'user' },
];

export function Shell({ children }: { children: ReactNode }) {
  const { user, api } = useApp();
  const loc = useLocation();
  const immersive = loc.pathname.startsWith('/watch');
  const isStaff = user?.roles.some((r) => r === 'admin' || r === 'producer' || r === 'analyst');
  return (
    <div className="min-h-screen overflow-x-clip bg-night text-ink">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-full focus:bg-amber focus:px-4 focus:py-2 focus:text-night">
        Skip to content
      </a>
      {!immersive && (
        <header className="sticky top-0 z-30 border-b border-white/5 bg-night/80 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
            <Link to="/" aria-label="Porch Light home">
              <Logo />
            </Link>
            <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
              {NAV.map((n) => (
                <NavLink key={n.to} to={n.to} end className={({ isActive }) => `rounded-full px-4 py-2 text-sm ${isActive ? 'bg-white/10 text-ink' : 'text-mute hover:text-ink'}`}>
                  {n.label}
                </NavLink>
              ))}
              {isStaff && (
                <NavLink to="/studio" className={({ isActive }) => `rounded-full px-4 py-2 text-sm ${isActive ? 'bg-amber/15 text-gold' : 'text-mute hover:text-gold'}`}>
                  StudioOS
                </NavLink>
              )}
            </nav>
            <div className="flex items-center gap-2">
              {api.mode === 'local' && <Pill tone="warn">Demo mode</Pill>}
              {user ? (
                <Link to="/profile" className="flex items-center gap-1 rounded-full bg-white/5 px-3 py-1.5 text-sm text-gold" aria-label={`${user.creditBalance} credits`}>
                  <Icon name="coin" className="h-4 w-4" /> {user.creditBalance}
                </Link>
              ) : (
                <Link to="/profile" className="rounded-full bg-amber px-4 py-1.5 text-sm font-semibold text-night">
                  Sign in
                </Link>
              )}
            </div>
          </div>
        </header>
      )}
      <main id="main" className={immersive ? '' : 'mx-auto max-w-6xl px-4 pb-28 pt-4 md:pb-12'}>
        {children}
      </main>
      {!immersive && (
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/5 bg-night/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden" aria-label="Primary">
          <div className="grid grid-cols-4">
            {[...NAV, { to: isStaff ? '/studio' : '/profile#watchlist', label: isStaff ? 'Studio' : 'My List', icon: isStaff ? 'studio' : 'bookmark' }].map((n) => (
              <NavLink key={n.label} to={n.to} end={n.to === '/'} className={({ isActive }) => `flex flex-col items-center gap-0.5 py-2.5 text-[11px] ${isActive ? 'text-amber' : 'text-mute'}`}>
                <Icon name={n.icon} />
                {n.label}
              </NavLink>
            ))}
          </div>
        </nav>
      )}
      <AuthModal />
      <PaywallModal />
      <Toasts />
    </div>
  );
}

function Toasts() {
  const { toasts } = useApp();
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4 md:bottom-6">
      {toasts.map((t) => (
        <div key={t.id} className={`fade-in pointer-events-auto rounded-full px-4 py-2 text-sm shadow-lg ${t.tone === 'ok' ? 'bg-ink text-night' : 'bg-red-500 text-white'}`}>
          {t.msg}
        </div>
      ))}
    </div>
  );
}

export function AuthForm({ onDone }: { onDone?: () => void }) {
  const { api, reload, toast } = useApp();
  const [mode, setMode] = useState<'in' | 'up'>('in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [ref, setRef] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      if (mode === 'in') await api.signIn(email, password);
      else await api.signUp(email, password, name, ref || undefined);
      await reload();
      toast(mode === 'in' ? 'Welcome back' : 'Account created');
      onDone?.();
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setBusy(false);
    }
  }
  async function quick(email: string) {
    setBusy(true);
    try {
      await api.signIn(email, DEMO_PASSWORD);
      await reload();
      toast('Signed in to demo account');
      onDone?.();
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-4">
      {api.mode === 'local' && (
        <div className="rounded-2xl border border-amber/25 bg-amber/5 p-3 text-sm">
          <p className="mb-2 text-mute">Demo accounts (data stays in this browser):</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => quick('viewer@demo.porchlight')} disabled={busy}>
              Demo viewer
            </Button>
            <Button size="sm" variant="outline" onClick={() => quick('founder@demo.porchlight')} disabled={busy}>
              Founder / admin
            </Button>
          </div>
        </div>
      )}
      <form onSubmit={submit} className="space-y-3">
        {mode === 'up' && (
          <Field label="Display name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} autoComplete="nickname" required />
          </Field>
        )}
        <Field label="Email">
          <input className={inputCls} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </Field>
        <Field label="Password" hint={mode === 'up' ? 'At least 8 characters' : undefined}>
          <input className={inputCls} type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required minLength={mode === 'up' ? 8 : 1} />
        </Field>
        {mode === 'up' && (
          <Field label="Referral code (optional)">
            <input className={inputCls} value={ref} onChange={(e) => setRef(e.target.value)} />
          </Field>
        )}
        {err && (
          <p role="alert" className="text-sm text-red-300">
            {err}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {mode === 'in' ? 'Sign in' : 'Create account'}
        </Button>
      </form>
      <button className="w-full text-center text-sm text-mute hover:text-gold" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
        {mode === 'in' ? 'New here? Create an account' : 'Have an account? Sign in'}
      </button>
    </div>
  );
}

function AuthModal() {
  const { authOpen, closeAuth } = useApp();
  return (
    <Modal open={!!authOpen} onClose={closeAuth} title={authOpen ?? 'Sign in'}>
      <AuthForm onDone={closeAuth} />
    </Modal>
  );
}

function PaywallModal() {
  const { paywall, openPaywall, api, user, config, reload, toast, requireAuth } = useApp();
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  if (!paywall) return null;
  const { episode, series } = paywall;
  const close = () => openPaywall(null);
  async function run(fn: () => Promise<unknown>, msg: string) {
    if (!requireAuth('Sign in to unlock episodes')) return;
    setBusy(true);
    try {
      await fn();
      await reload();
      toast(msg);
      paywall?.onUnlocked?.();
      close();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  }
  const enough = (user?.creditBalance ?? 0) >= episode.priceCredits;
  return (
    <Modal open onClose={close} title={`Unlock Episode ${episode.number}`}>
      <p className="mb-4 text-sm text-mute">
        <span className="text-ink">{series.title}</span> — “{episode.title}”. Episodes 1–{config.freeEpisodesPerSeries} are free.
      </p>
      <div className="space-y-3">
        <div className="rounded-2xl border border-amber/40 bg-amber/10 p-4 glow-amber">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold text-gold">Porch Light Premium</p>
              <p className="text-xs text-mute">Every episode, every series. Cancel anytime.</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button disabled={busy} onClick={() => run(() => api.subscribe('monthly'), 'Subscribed (simulated)')}>
              {formatUsd(config.monthlyPriceUsd)}/mo
            </Button>
            <Button variant="outline" disabled={busy} onClick={() => run(() => api.subscribe('annual'), 'Subscribed (simulated)')}>
              {formatUsd(config.annualPriceUsd)}/yr · save {annualSavingsPercent(config)}%
            </Button>
          </div>
        </div>
        <div className="rounded-2xl border border-line p-4">
          <p className="text-sm">
            Unlock this episode for <b className="text-gold">{episode.priceCredits} credits</b>
            {user && <span className="text-mute"> · you have {user.creditBalance}</span>}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || (!!user && !enough)} onClick={() => run(() => api.unlockEpisode(episode.id), 'Episode unlocked')}>
              Use credits
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => api.unlockSeason(series.id), 'Season unlocked')}>
              Full season · {series.seasonPriceCredits} cr
            </Button>
            {config.adSupportedUnlocks && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => api.watchAdUnlock(episode.id), 'Unlocked with ad (simulated)')}>
                Watch an ad
              </Button>
            )}
          </div>
          {user && !enough && (
            <button className="mt-2 text-xs text-gold underline" onClick={() => { close(); nav('/profile#credits'); }}>
              Get more credits
            </button>
          )}
        </div>
        <p className="text-center text-[11px] text-mute">
          Simulated checkout — no real payment is taken.{config.pricingIsProvisional && ' Prices are test assumptions.'}
        </p>
      </div>
    </Modal>
  );
}

export function SeriesCard({ series, wide }: { series: Series; wide?: boolean }) {
  const { episodes } = useApp();
  const count = episodes.filter((e) => e.seriesId === series.id).length;
  return (
    <Link
      to={`/series/${series.slug}`}
      className={`group block shrink-0 ${wide ? 'w-full' : 'w-36 sm:w-44'}`}
      aria-label={`${series.title}, ${series.genres.join(', ')}`}
    >
      <div className="relative aspect-[9/16] overflow-hidden rounded-2xl border border-white/5 bg-panel transition group-hover:border-amber/40">
        <CoverArt series={series} className="h-full w-full transition duration-500 group-hover:scale-[1.03]" />
        <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
          {series.status !== 'published' && <StatusBadge status={series.status} />}
        </div>
      </div>
      <p className="mt-2 truncate text-sm font-medium text-ink">{series.title}</p>
      <p className="truncate text-xs text-mute">
        {series.genres[0]} · {count} eps
      </p>
    </Link>
  );
}

export function Row({ title, children, id }: { title: string; children: ReactNode; id?: string }) {
  return (
    <section className="mt-8" aria-labelledby={id}>
      <h2 id={id} className="mb-3 font-display text-xl text-ink">
        {title}
      </h2>
      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">{children}</div>
    </section>
  );
}
