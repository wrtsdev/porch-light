// Key art for series that have founder-supplied artwork. Series without an
// entry fall back to generated cover art. (Next step: upload key art per
// series from StudioOS → Content.)
import ctlFull from '../assets/ctl-keyart.webp';
import ctlCard from '../assets/ctl-keyart-card.webp';

export interface KeyArt {
  full: string; // backdrop / hero
  card: string; // poster cards
  alt: string;
  focus: string; // CSS object-position
}

export const KEYART: Record<string, KeyArt> = {
  'chasing-the-light': {
    full: ctlFull,
    card: ctlCard,
    alt: 'A rain-soaked city street at night: one amber streetlight glows beside a lit corner shop while the far end of the block fades into darkness.',
    focus: '35% 30%',
  },
};

export const keyArtFor = (slug?: string) => (slug ? KEYART[slug] : undefined);

// Episode artwork (thumbnail + player opening frame). Ep 01 still = Shot 02 keyframe.
import e01Poster from '../assets/ctl-e01-poster.webp';
import e01Thumb from '../assets/ctl-e01-thumb.webp';
import maraPortrait from '../assets/char-mara-portrait.webp';

export interface EpisodeArt {
  poster: string;
  thumb: string;
  alt: string;
}

export const EPISODE_ART: Record<string, EpisodeArt> = {
  'ep-ctl-1-1': {
    poster: e01Poster,
    thumb: e01Thumb,
    alt: 'Mara Kline stands in heavy rain under an amber streetlight outside a lit shop, phone in hand, looking down the dark block.',
  },
};

export const CHARACTER_ART: Record<string, { portrait: string; alt: string }> = {
  'chr-ctl-1': { portrait: maraPortrait, alt: 'Mara Kline in a wet raincoat under a streetlight, holding her phone.' },
};
