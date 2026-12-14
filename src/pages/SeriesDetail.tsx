import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { decideAccess } from '../../shared/monetization';
import type { Episode } from '../../shared/types';
import type { PublicCharacter } from '../lib/api';
import { errMsg, useApp } from '../lib/store';
import { seriesJsonLd, useSeo } from '../lib/seo';
import { CoverArt } from '../components/CoverArt';
import { CHARACTER_ART, EPISODE_ART, keyArtFor } from '../lib/keyart';
import { Button, Icon, Pill, StatusBadge, fmtTime, inputCls } from '../components/ui';

export default function SeriesDetail() {
  const { slug } = useParams();
  const { series, episodes, progress, watchlist, setWatchlist, user, config, api, toast, requireAuth, openPaywall, reload } = useApp();
  const s = series.find((x) => x.slug === slug);
  const eps = useMemo(() => episodes.filter((e) => e.seriesId === s?.id).sort((a, b) => a.number - b.number), [episodes, s]);
  const [cast, setCast] = useState<PublicCharacter[]>([]);
  const [email, setEmail] = useState('');
  const nav = useNavigate();
  const jsonLd = useMemo(() => (s ? seriesJsonLd(s, eps, typeof location !== 'undefined' ? location.origin : undefined) : undefined), [s, eps]);
  useSeo(s ? `${s.title} — Porch Light Original` : 'Series — Porch Light', s?.synopsis ?? '', jsonLd);

  useEffect(() => {
    if (s) {
      api.listPublicCharacters(s.id).then(setCast).catch(() => undefined);
      api.track('series_view', { seriesId: s.id });
    }
  }, [s, api]);

  if (!s) return <div className="py-20 text-center text-mute">Series not found. <Link className="text-gold underline" to="/discover">Discover</Link></div>;

  const inList = watchlist.includes(s.id);
  const lastProgress = progress.filter((p) => p.seriesId === s.id).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  const resumeEp = lastProgress ? eps.find((e) => e.id === lastProgress.episodeId) : undefined;
  const playable = eps.filter((e) => e.status !== 'placeholder');
  const trailer = eps.find((e) => e.id === s.trailerEpisodeId);

  async function toggleList() {
    if (!requireAuth('Sign in to save series to your list')) return;
    try {
      setWatchlist(await api.toggleWatchlist(s!.id));
      toast(inList ? 'Removed from My List' : 'Added to My List');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  }

  function open(ep: Episode) {
    if (ep.status === 'placeholder') {
      toast('This episode is still in development.');
      return;
    }
    const d = decideAccess(ep, user, config);
    if (!d.allowed) openPaywall({ episode: ep, series: s!, onUnlocked: () => nav(`/watch/${ep.id}`) });
    else nav(`/watch/${ep.id}`);
  }

  async function share() {
    const url = location.href;
    api.track('share', { seriesId: s!.id });
    try {
      if (navigator.share) await navigator.share({ title: s!.title, text: s!.tagline, url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied');
      }
    } catch {
      /* user cancelled */
    }
  }

  function capture(e: FormEvent) {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast('Enter a valid email', 'err');
    api
      .captureEmail(email, s!.id)
      .then(() => {
        api.track('email_capture', { seriesId: s!.id });
        setEmail('');
        toast('You’re on the list for new episodes');
      })
      .catch((x) => toast(errMsg(x), 'err'));
  }

  const art = keyArtFor(s.slug);

  return (
    <article className="fade-in relative">
      {art && (
        // Series backdrop: full-bleed key art fading into the page behind the header.
        <div className="pointer-events-none absolute -top-4 left-1/2 -z-0 h-[78vh] max-h-[820px] w-screen -translate-x-1/2 overflow-hidden" aria-hidden="true">
          <img src={art.full} alt="" className="h-full w-full object-cover opacity-55" style={{ objectPosition: art.focus }} />
          <div className="absolute inset-0 bg-gradient-to-b from-night/30 via-night/70 to-night" />
          <div className="absolute inset-0 bg-gradient-to-r from-night/80 via-transparent to-night/60" />
        </div>
      )}
      <div className="relative z-10 grid gap-6 md:grid-cols-[280px_1fr]">
        <div className="mx-auto w-52 md:w-full">
          <div className="overflow-hidden rounded-3xl border border-white/10 shadow-2xl shadow-black/60">
            <CoverArt series={s} className="aspect-[9/16] w-full" large />
          </div>
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Pill tone="amber">Porch Light Original</Pill>
            <StatusBadge status={s.status} />
            {s.provisional && <Pill tone="warn">Provisional</Pill>}
          </div>
          <h1 className="mt-2 font-display text-4xl">{s.title}</h1>
          <p className="mt-1 text-gold">{s.tagline}</p>
          <p className="mt-2 text-sm text-mute">
            {s.genres.join(' · ')} · <span className="rounded border border-line px-1">{s.contentRating}</span> · {eps.length} episodes · {playable.length} watchable
          </p>
          <p className="mt-4 max-w-2xl leading-relaxed text-ink/90">{s.synopsis}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {resumeEp && resumeEp.status !== 'placeholder' ? (
              <Button size="lg" onClick={() => open(resumeEp)}>
                <Icon name="play" filled className="h-4 w-4" /> Resume Ep {resumeEp.number} · {fmtTime(lastProgress!.positionSec)}
              </Button>
            ) : playable[0] ? (
              <Button size="lg" onClick={() => open(playable[0])}>
                <Icon name="play" filled className="h-4 w-4" /> Play Episode {playable[0].number}
              </Button>
            ) : (
              <Button size="lg" disabled>
                Coming soon
              </Button>
            )}
            {trailer && trailer.status !== 'placeholder' && (
              <Button size="lg" variant="ghost" onClick={() => nav(`/watch/${trailer.id}?trailer=1`)}>
                Trailer
              </Button>
            )}
            <Button size="lg" variant="outline" onClick={toggleList} aria-pressed={inList}>
              <Icon name="bookmark" filled={inList} className="h-4 w-4" /> {inList ? 'In My List' : 'My List'}
            </Button>
            <Button size="lg" variant="ghost" onClick={share} aria-label="Share">
              <Icon name="share" className="h-4 w-4" />
            </Button>
          </div>
          {playable.length > 0 && !user?.unlockedSeriesIds.includes(s.id) && user?.subscription.status !== 'active' && (
            <button
              className="mt-3 text-sm text-gold underline-offset-4 hover:underline"
              onClick={async () => {
                if (!requireAuth('Sign in to unlock the full season')) return;
                try {
                  await api.unlockSeason(s.id);
                  await reload();
                  toast('Full season unlocked');
                } catch (e) {
                  toast(errMsg(e), 'err');
                }
              }}
            >
              Unlock the full season for {s.seasonPriceCredits} credits
            </button>
          )}
        </div>
      </div>

      <section className="relative z-10 mt-10" aria-labelledby="eps">
        <h2 id="eps" className="mb-3 font-display text-2xl">
          Season 1
        </h2>
        <ol className="grid gap-2 sm:grid-cols-2">
          {eps.map((ep) => {
            const d = decideAccess(ep, user, config);
            const p = progress.find((x) => x.episodeId === ep.id);
            const placeholder = ep.status === 'placeholder';
            return (
              <li key={ep.id}>
                <button
                  onClick={() => open(ep)}
                  className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition ${placeholder ? 'border-dashed border-line' : 'border-line hover:border-amber/40'}`}
                  aria-label={`Episode ${ep.number}: ${ep.title}. ${placeholder ? 'In development' : d.allowed ? 'Available' : 'Locked'}`}
                >
                  {EPISODE_ART[ep.id] ? (
                    <span className="relative h-14 w-10 shrink-0 overflow-hidden rounded-lg">
                      <img src={EPISODE_ART[ep.id].thumb} alt="" className="h-full w-full object-cover" style={{ objectPosition: '40% 25%' }} loading="lazy" />
                      <span className="absolute bottom-0.5 left-1 font-display text-sm text-gold drop-shadow">{ep.number}</span>
                    </span>
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 font-display text-lg text-gold">{ep.number}</span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{ep.title}</span>
                    <span className="block text-xs text-mute">
                      {fmtTime(ep.durationSec)} · {placeholder ? 'In development' : ep.status === 'demo' ? 'Demo footage' : 'Episode'}
                    </span>
                    {p && !placeholder && (
                      <span className="mt-1 block h-0.5 rounded-full bg-white/10">
                        <span className="block h-0.5 rounded-full bg-amber" style={{ width: `${p.completed ? 100 : (p.positionSec / Math.max(1, p.durationSec)) * 100}%` }} />
                      </span>
                    )}
                  </span>
                  {placeholder ? (
                    <Pill>Soon</Pill>
                  ) : d.allowed ? (
                    d.reason === 'free' ? <Pill tone="amber">Free</Pill> : <Icon name="play" className="h-4 w-4 text-gold" />
                  ) : (
                    <span className="flex items-center gap-1 text-xs text-mute">
                      <Icon name="lock" className="h-4 w-4" />
                      {ep.priceCredits}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      {cast.length > 0 && (
        <section id="cast" className="mt-10" aria-labelledby="cast-h">
          <h2 id="cast-h" className="mb-3 font-display text-2xl">
            Characters
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cast.map((c) => (
              <div key={c.id} className="flex gap-3 rounded-2xl border border-line bg-panel/50 p-4">
                {CHARACTER_ART[c.id] && <img src={CHARACTER_ART[c.id].portrait} alt={CHARACTER_ART[c.id].alt} className="h-24 w-20 shrink-0 rounded-xl object-cover" loading="lazy" />}
                <div className="min-w-0">
                <p className="font-medium text-ink">{c.name}</p>
                <p className="mt-1 text-sm text-mute">{c.description}</p>
                <p className="mt-2 text-xs text-gold/80">{c.personality}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="mt-10 rounded-3xl border border-line bg-gradient-to-br from-panel to-night p-6">
        <h2 className="font-display text-xl">New episodes are on the way</h2>
        <p className="mt-1 text-sm text-mute">Get notified when the next chapter of {s.title} drops.</p>
        <form onSubmit={capture} className="mt-4 flex max-w-md gap-2">
          <input className={inputCls} type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email address" />
          <Button type="submit">Notify me</Button>
        </form>
        <p className="mt-2 text-[11px] text-mute">We’ll only email you about Porch Light releases. Unsubscribe anytime.</p>
      </section>
    </article>
  );
}
