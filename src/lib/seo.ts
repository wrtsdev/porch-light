import { useEffect } from 'react';
import type { Episode, Series } from '../../shared/types';

function setMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.content = content;
}

/** Client-side SEO + social metadata. The server also injects these for crawlers. */
export function useSeo(title: string, description: string, jsonLd?: object) {
  useEffect(() => {
    document.title = title;
    setMeta('name', 'description', description);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', description);
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', description);
    let script = document.getElementById('jsonld') as HTMLScriptElement | null;
    if (jsonLd) {
      if (!script) {
        script = document.createElement('script');
        script.type = 'application/ld+json';
        script.id = 'jsonld';
        document.head.appendChild(script);
      }
      script.textContent = JSON.stringify(jsonLd);
    } else script?.remove();
  }, [title, description, jsonLd]);
}

/** schema.org TVSeries structured data for AI / search discovery. */
export function seriesJsonLd(series: Series, episodes: Episode[], origin = 'https://porchlight.example') {
  return {
    '@context': 'https://schema.org',
    '@type': 'TVSeries',
    name: series.title,
    description: series.synopsis,
    genre: series.genres,
    contentRating: series.contentRating,
    url: `${origin}/series/${series.slug}`,
    productionCompany: { '@type': 'Organization', name: 'Porch Light Studios' },
    numberOfEpisodes: episodes.length,
    episode: episodes
      .filter((e) => e.status !== 'placeholder')
      .map((e) => ({ '@type': 'TVEpisode', episodeNumber: e.number, name: e.title, timeRequired: `PT${e.durationSec}S` })),
  };
}
