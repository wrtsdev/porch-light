import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApp } from '../lib/store';
import { useSeo } from '../lib/seo';
import type { PublicCharacter } from '../lib/api';
import { SeriesCard } from '../components/Shell';
import { Icon, inputCls } from '../components/ui';

const GENRES = ['All', 'Thriller', 'Suspense', 'Supernatural', 'Romance', 'Science Fiction', 'Mystery', 'Historical Fiction', 'Corporate Drama', 'Comedy'];

export default function Discover() {
  const { series, episodes, api } = useApp();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get('q') ?? '');
  const genre = params.get('genre') ?? 'All';
  const [chars, setChars] = useState<PublicCharacter[]>([]);
  useSeo('Discover — Porch Light', 'Search Porch Light originals by series, genre, character and keyword.');

  useEffect(() => {
    api.listPublicCharacters().then(setChars).catch(() => undefined);
  }, [api]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (q) api.track('search', { q: q.slice(0, 60) });
    }, 800);
    return () => clearTimeout(t);
  }, [q, api]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return series.filter((s) => {
      if (genre !== 'All' && !s.genres.includes(genre)) return false;
      if (!needle) return true;
      const hay = [
        s.title,
        s.tagline,
        s.synopsis,
        ...s.genres,
        ...chars.filter((c) => c.seriesId === s.id).flatMap((c) => [c.name, c.description]),
        ...episodes.filter((e) => e.seriesId === s.id).map((e) => e.title),
      ]
        .join(' ')
        .toLowerCase();
      return needle.split(/\s+/).every((w) => hay.includes(w));
    });
  }, [series, episodes, chars, q, genre]);

  const charHits = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n.length < 2 ? [] : chars.filter((c) => c.name.toLowerCase().includes(n)).slice(0, 6);
  }, [chars, q]);

  const epHits = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n.length < 2 ? [] : episodes.filter((e) => `${e.title} ${e.logline}`.toLowerCase().includes(n)).slice(0, 8);
  }, [episodes, q]);

  const setGenre = (g: string) => {
    const p = new URLSearchParams(params);
    if (g === 'All') p.delete('genre');
    else p.set('genre', g);
    setParams(p, { replace: true });
  };

  return (
    <div className="fade-in">
      <h1 className="font-display text-3xl">Discover</h1>
      <div className="relative mt-4">
        <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-mute" />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search series, characters, genres, episodes…"
          aria-label="Search"
          className={`${inputCls} rounded-full py-3 pl-10`}
        />
      </div>
      <div className="no-scrollbar -mx-4 mt-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="Filter by genre">
        {GENRES.map((g) => (
          <button
            key={g}
            onClick={() => setGenre(g)}
            aria-pressed={genre === g}
            className={`shrink-0 rounded-full px-4 py-1.5 text-sm ${genre === g ? 'bg-amber text-night' : 'border border-line text-mute hover:text-ink'}`}
          >
            {g}
          </button>
        ))}
      </div>

      {charHits.length > 0 && (
        <section className="mt-6" aria-label="Matching characters">
          <h2 className="mb-2 text-sm uppercase tracking-wider text-mute">Characters</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {charHits.map((c) => {
              const s = series.find((x) => x.id === c.seriesId);
              return (
                <Link key={c.id} to={s ? `/series/${s.slug}#cast` : '#'} className="rounded-2xl border border-line p-3 hover:border-amber/40">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-mute">
                    {s?.title} · {c.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {epHits.length > 0 && (
        <section className="mt-6" aria-label="Matching episodes">
          <h2 className="mb-2 text-sm uppercase tracking-wider text-mute">Episodes</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {epHits.map((e) => {
              const s = series.find((x) => x.id === e.seriesId);
              return (
                <li key={e.id}>
                  <Link to={e.status === 'placeholder' ? `/series/${s?.slug}` : `/watch/${e.id}`} className="block rounded-2xl border border-line p-3 hover:border-amber/40">
                    <p className="text-sm font-medium">
                      Ep {e.number} · {e.title}
                    </p>
                    <p className="text-xs text-mute">
                      {s?.title} · {e.status === 'placeholder' ? 'In development' : 'Demo footage'}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className="mt-6" aria-live="polite">
        <h2 className="mb-3 text-sm uppercase tracking-wider text-mute">
          {results.length} {results.length === 1 ? 'series' : 'series'}
          {genre !== 'All' && ` in ${genre}`}
        </h2>
        {results.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-mute">No matches. Try another word or genre.</p>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {results.map((s) => (
              <div key={s.id}>
                <SeriesCard series={s} wide />
                <p className="mt-1 line-clamp-2 text-xs text-mute">{s.tagline}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10 rounded-3xl bg-gradient-to-br from-panel to-navy p-6">
        <p className="text-xs uppercase tracking-widest text-amber">Featured collection</p>
        <h2 className="mt-1 font-display text-2xl">Don’t turn off the lights</h2>
        <p className="mt-1 text-sm text-mute">Supernatural suspense built for one-more-episode nights.</p>
        <div className="no-scrollbar -mx-2 mt-4 flex gap-3 overflow-x-auto px-2">
          {series
            .filter((s) => s.genres.some((g) => ['Thriller', 'Suspense', 'Mystery', 'Supernatural'].includes(g)))
            .map((s) => (
              <SeriesCard key={s.id} series={s} />
            ))}
        </div>
      </section>
    </div>
  );
}
