import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import { useApp } from '../lib/store';
import { useSeo } from '../lib/seo';
import { EPISODE_ART, keyArtFor } from '../lib/keyart';
import { CoverArt } from '../components/CoverArt';
import { Row, SeriesCard } from '../components/Shell';
import { Button, Icon, Pill, StatusBadge } from '../components/ui';

const GENRES = ['Thriller', 'Suspense', 'Romance', 'Science Fiction', 'Mystery', 'Historical Fiction', 'Corporate Drama', 'Comedy'];

export default function Home() {
  const { series, episodes, progress, user, ready } = useApp();
  useSeo('Porch Light — Original stories. Powerful moments.', 'Cinematic vertical microdramas from Porch Light Studios. Start free.');
  const featured = series.find((s) => s.featured) ?? series[0];
  const trending = useMemo(() => [...series].sort((a, b) => b.trendingScore - a.trendingScore), [series]);
  const newest = useMemo(() => [...series].sort((a, b) => b.releasedAt.localeCompare(a.releasedAt)), [series]);

  const continueItems = useMemo(
    () =>
      [...progress]
        .filter((p) => !p.completed)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((p) => ({ p, ep: episodes.find((e) => e.id === p.episodeId), s: series.find((x) => x.id === p.seriesId) }))
        .filter((x) => x.ep && x.s)
        .slice(0, 8),
    [progress, episodes, series],
  );

  if (!ready) return <div className="py-24 text-center text-mute">Loading…</div>;
  if (!featured) return <div className="py-24 text-center text-mute">No series yet.</div>;
  const firstEp = episodes.find((e) => e.seriesId === featured.id && e.number === 1);
  const art = keyArtFor(featured.slug);

  return (
    <div className="fade-in">
      {/* Featured hero */}
      {art ? (
        <section className="relative -mx-4 overflow-hidden md:mx-0 md:rounded-3xl" aria-label="Featured series">
          <img src={art.full} alt={art.alt} className="absolute inset-0 h-full w-full object-cover md:left-auto md:w-[62%]" style={{ objectPosition: art.focus }} fetchPriority="high" />
          <div className="absolute inset-0 bg-gradient-to-t from-night from-30% via-night/60 via-55% to-night/0 md:bg-gradient-to-r md:from-night md:from-10% md:via-night/70 md:via-45% md:to-night/0" />
          <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-night to-transparent" />
          <div className="relative z-10 flex max-w-2xl flex-col justify-end gap-3 p-6 pt-[52vh] md:min-h-[560px] md:p-12 md:pt-24">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="amber">Porch Light Original</Pill>
              <StatusBadge status={featured.status} />
              <Pill>{featured.contentRating}</Pill>
            </div>
            <h1 className="font-display text-4xl leading-tight text-ink md:text-6xl">{featured.title}</h1>
            <p className="text-lg text-gold">{featured.tagline}</p>
            <p className="max-w-xl text-sm text-mute md:text-base">{featured.synopsis}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {firstEp && (
                <Link to={`/watch/${firstEp.id}`}>
                  <Button size="lg">
                    <Icon name="play" filled className="h-4 w-4" /> Watch Episode 1 free
                  </Button>
                </Link>
              )}
              <Link to={`/series/${featured.slug}`}>
                <Button size="lg" variant="ghost">
                  Details
                </Button>
              </Link>
            </div>
          </div>
        </section>
      ) : (
      <section className="relative -mx-4 overflow-hidden md:mx-0 md:rounded-3xl" aria-label="Featured series">
        <div className="grid md:grid-cols-[1fr_320px]">
          <div className="relative z-10 flex flex-col justify-end gap-3 p-6 pt-56 md:p-10 md:pt-24">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone="amber">Porch Light Original</Pill>
              <StatusBadge status={featured.status} />
              <Pill>{featured.contentRating}</Pill>
            </div>
            <h1 className="font-display text-4xl leading-tight text-ink md:text-6xl">{featured.title}</h1>
            <p className="text-lg text-gold">{featured.tagline}</p>
            <p className="max-w-xl text-sm text-mute md:text-base">{featured.synopsis}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {firstEp && (
                <Link to={`/watch/${firstEp.id}`}>
                  <Button size="lg">
                    <Icon name="play" filled className="h-4 w-4" /> Watch Episode 1 free
                  </Button>
                </Link>
              )}
              <Link to={`/series/${featured.slug}`}>
                <Button size="lg" variant="ghost">
                  Details
                </Button>
              </Link>
            </div>
          </div>
          <div className="absolute inset-0 md:relative md:p-6">
            <CoverArt series={featured} showTitle={false} className="h-full w-full object-cover opacity-70 md:rounded-2xl md:opacity-100" />
            <div className="absolute inset-0 bg-gradient-to-t from-night via-night/60 to-transparent md:hidden" />
          </div>
        </div>
        <div className="absolute inset-0 -z-0 hidden bg-gradient-to-br from-navy via-night to-charcoal md:block" />
      </section>
      )}

      {/* Promotional banner */}
      {!user?.subscription || user.subscription.status !== 'active' ? (
        <Link to="/profile#plans" className="mt-6 flex items-center justify-between gap-3 rounded-2xl border border-amber/30 bg-gradient-to-r from-amber/15 to-transparent px-5 py-4">
          <div>
            <p className="font-semibold text-gold">First 3 episodes of every series are free</p>
            <p className="text-sm text-mute">Go Premium to keep the light on.</p>
          </div>
          <Icon name="chevronLeft" className="h-5 w-5 rotate-180 text-gold" />
        </Link>
      ) : null}

      {continueItems.length > 0 && (
        <Row title="Continue watching" id="row-continue">
          {continueItems.map(({ p, ep, s }) => (
            <Link key={p.episodeId} to={`/watch/${ep!.id}`} className="w-56 shrink-0 rounded-2xl border border-white/5 bg-panel p-3 hover:border-amber/40">
              <p className="truncate text-sm font-medium">{s!.title}</p>
              <p className="truncate text-xs text-mute">
                Ep {ep!.number} · {ep!.title}
              </p>
              <div className="mt-3 h-1 rounded-full bg-white/10" role="progressbar" aria-valuenow={Math.round((p.positionSec / p.durationSec) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
                <div className="h-1 rounded-full bg-amber" style={{ width: `${Math.min(100, (p.positionSec / Math.max(1, p.durationSec)) * 100)}%` }} />
              </div>
            </Link>
          ))}
        </Row>
      )}

      <Row title={`${featured.title} · Season 1`} id="row-episodes">
        {episodes
          .filter((e) => e.seriesId === featured.id)
          .slice(0, 8)
          .map((e) => (
            <Link
              key={e.id}
              to={e.status === 'placeholder' ? `/series/${featured.slug}` : `/watch/${e.id}`}
              className={`relative w-40 shrink-0 overflow-hidden rounded-2xl border p-3 ${e.status === 'placeholder' ? 'border-dashed border-line' : 'border-white/5 bg-panel hover:border-amber/40'}`}
            >
              {EPISODE_ART[e.id] && (
                <>
                  <img src={EPISODE_ART[e.id].thumb} alt="" className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: '40% 25%' }} loading="lazy" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 via-55% to-black/0" />
                </>
              )}
              <div className="relative">
              <p className="font-display text-2xl text-gold">{String(e.number).padStart(2, '0')}</p>
              <p className="mt-1 truncate text-sm font-medium">{e.title}</p>
              <p className="mt-0.5 line-clamp-2 text-xs text-mute">{e.logline}</p>
              <p className="mt-2 text-[11px] text-mute">
                {e.status === 'placeholder' ? 'In development' : e.access === 'free' ? 'Free · demo footage' : `Premium · ${e.priceCredits} cr`}
              </p>
              </div>
            </Link>
          ))}
      </Row>

      {trending.length > 1 && (
        <Row title="Trending now" id="row-trending">
          {trending.map((s) => (
            <SeriesCard key={s.id} series={s} />
          ))}
        </Row>
      )}

      {newest.length > 1 && (
        <Row title="New & upcoming" id="row-new">
          {newest.map((s) => (
            <SeriesCard key={s.id} series={s} />
          ))}
        </Row>
      )}

      <section className="mt-8 rounded-3xl border border-line bg-gradient-to-br from-panel to-night p-6" aria-label="Coming next">
        <p className="text-xs uppercase tracking-widest text-amber">Coming next</p>
        <h2 className="mt-1 font-display text-2xl">The Porch Light slate</h2>
        <p className="mt-1 text-sm text-mute">Additional original series will be added after the pilot is validated.</p>
      </section>

      <section className="mt-8" aria-labelledby="row-genres">
        <h2 id="row-genres" className="mb-3 font-display text-xl">
          Browse by genre
        </h2>
        <div className="flex flex-wrap gap-2">
          {GENRES.map((g) => (
            <Link key={g} to={`/discover?genre=${encodeURIComponent(g)}`} className="rounded-full border border-line px-4 py-2 text-sm text-mute hover:border-amber/50 hover:text-gold">
              {g}
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-8 rounded-3xl border border-dashed border-line p-5" aria-label="Recommendations">
        <p className="font-display text-lg">Recommended for you</p>
        <p className="mt-1 text-sm text-mute">
          Personalized recommendations appear here once enough viewing history exists. (Placeholder: the recommendation service is on the roadmap.)
        </p>
      </section>
    </div>
  );
}
