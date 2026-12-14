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
