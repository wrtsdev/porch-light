import type { Series } from '../../shared/types';
import { keyArtFor } from '../lib/keyart';

/**
 * Generated, original placeholder artwork (no third-party assets). Replaced by
 * uploaded cover art once production artwork exists.
 */
export function CoverArt({ series, className = '', showTitle = true, large = false }: { series: Series; className?: string; showTitle?: boolean; large?: boolean }) {
  const art = keyArtFor(series.slug);
  if (art) {
    return (
      <div className={`relative overflow-hidden bg-night ${className}`} style={{ containerType: 'inline-size' }}>
        <img src={large ? art.full : art.card} alt={showTitle ? '' : art.alt} className="absolute inset-0 h-full w-full object-cover" style={{ objectPosition: art.focus }} loading={large ? 'eager' : 'lazy'} decoding="async" />
        {showTitle && (
          <>
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/10 to-transparent" />
            <p className="absolute inset-x-2 bottom-[7%] text-center font-display text-[clamp(0.9rem,4.5cqw,1.6rem)] leading-tight text-ink drop-shadow">
              {series.title}
            </p>
          </>
        )}
        {showTitle && <span className="sr-only">{art.alt}</span>}
      </div>
    );
  }
  const { from, to, glow, motif } = series.art;
  const id = series.id.replace(/[^a-z0-9]/gi, '');
  return (
    <svg viewBox="0 0 270 480" className={className} role="img" aria-label={`${series.title} cover art`} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id={`bg${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={from} />
          <stop offset="1" stopColor={to} />
        </linearGradient>
        <radialGradient id={`gl${id}`} cx="50%" cy="40%" r="55%">
          <stop offset="0" stopColor={glow} stopOpacity=".95" />
          <stop offset=".35" stopColor={glow} stopOpacity=".35" />
          <stop offset="1" stopColor={glow} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`fade${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset=".45" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#05070d" stopOpacity=".95" />
        </linearGradient>
      </defs>
      <rect width="270" height="480" fill={`url(#bg${id})`} />
      {motif === 'beam' && (
        <>
          <path d="M135 70 L40 480 L230 480 Z" fill={glow} opacity=".14" />
          <path d="M135 70 L90 480 L180 480 Z" fill={glow} opacity=".18" />
          <circle cx="135" cy="70" r="70" fill={`url(#gl${id})`} />
          <rect x="128" y="58" width="14" height="22" rx="3" fill={glow} />
          <g fill="#05070d">
            <path d="M118 330c0-14 8-22 17-22s17 8 17 22v70h-34z" />
            <circle cx="135" cy="296" r="11" />
          </g>
          <path d="M0 360 C60 330 80 420 140 400 S230 340 270 370 V480 H0Z" fill="#05070d" opacity=".75" />
        </>
      )}
      {motif === 'city' && (
        <>
          <circle cx="135" cy="170" r="140" fill={`url(#gl${id})`} opacity=".5" />
          <g fill="#05070d">
            {[0, 34, 70, 108, 150, 190, 228].map((x, i) => (
              <rect key={x} x={x} y={260 - ((i * 37) % 120)} width="32" height="300" />
            ))}
          </g>
          <g fill={glow} opacity=".7">
            {Array.from({ length: 30 }).map((_, i) => (
              <rect key={i} x={6 + ((i * 41) % 250)} y={300 + ((i * 23) % 120)} width="4" height="6" />
            ))}
          </g>
        </>
      )}
      {motif === 'rose' && (
        <>
          <circle cx="135" cy="210" r="160" fill={`url(#gl${id})`} opacity=".6" />
          <path d="M0 330 Q135 290 270 330 V480 H0Z" fill="#0b1324" />
          <path d="M0 350 Q135 320 270 350" stroke={glow} strokeOpacity=".4" fill="none" />
          <circle cx="135" cy="200" r="38" fill={glow} opacity=".85" />
        </>
      )}
      {(motif === 'star' || motif === 'moon' || motif === 'lamp') && (
        <>
          <circle cx="135" cy="150" r="150" fill={`url(#gl${id})`} opacity=".55" />
          {Array.from({ length: 40 }).map((_, i) => (
            <circle key={i} cx={(i * 67) % 270} cy={(i * 43) % 260} r={i % 5 === 0 ? 1.6 : 0.8} fill="#fff" opacity=".7" />
          ))}
          <path d="M60 480 V300 h150 V480" fill="#05070d" />
          <path d="M135 300 V250" stroke={glow} strokeWidth="2" />
          <circle cx="135" cy="246" r="5" fill={glow} />
        </>
      )}
      <rect width="270" height="480" fill={`url(#fade${id})`} />
      {showTitle && (
        <text x="135" y="438" textAnchor="middle" fill="#f3ede2" style={{ font: '600 24px var(--font-display)', letterSpacing: '0.5px' }}>
          {series.title.length > 18 ? series.title.slice(0, 17) + '…' : series.title}
        </text>
      )}
    </svg>
  );
}
