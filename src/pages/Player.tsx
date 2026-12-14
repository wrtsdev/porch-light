import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { Playback } from '../lib/api';
import { errMsg, useApp } from '../lib/store';
import { Button, Icon, Pill, fmtTime } from '../components/ui';
import { EPISODE_ART } from '../lib/keyart';

export default function Player() {
  const { episodeId } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { api, series, episodes, progress, likes, setLikes, watchlist, setWatchlist, setProgressLocal, openPaywall, requireAuth, toast, user } = useApp();
  const ep = episodes.find((e) => e.id === episodeId);
  const s = series.find((x) => x.id === ep?.seriesId);
  const siblings = useMemo(() => episodes.filter((e) => e.seriesId === ep?.seriesId).sort((a, b) => a.number - b.number), [episodes, ep]);
  const idx = siblings.findIndex((e) => e.id === ep?.id);

  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const lastSave = useRef(0);
  const touchY = useRef<number | null>(null);
  const [pb, setPb] = useState<Playback | null>(null);
  const [loading, setLoading] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cc, setCc] = useState(true);
  const [showList, setShowList] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [chrome, setChrome] = useState(true);

  const load = useCallback(async () => {
    if (!ep) return;
    setLoading(true);
    setPb(null);
    setCountdown(null);
    try {
      const p = await api.getPlayback(ep.id);
      setPb(p);
      if (!p.allowed && p.reason === 'locked') api.track('paywall_view', { episodeId: ep.id });
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setLoading(false);
    }
  }, [api, ep, toast]);

  useEffect(() => {
    void load();
  }, [load, user?.subscription.status, user?.unlockedEpisodeIds.length, user?.unlockedSeriesIds.length]);

  // Adaptive HLS from the video service: Safari/iOS play it natively; other
  // browsers load hls.js on demand (kept out of the main bundle).
  const isHls = !!pb?.src && pb.src.includes('.m3u8');
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !pb?.src || !isHls) return;
    if (v.canPlayType('application/vnd.apple.mpegurl')) {
      v.src = pb.src;
      return;
    }
    let destroyed = false;
    let hls: { destroy: () => void } | null = null;
    void import('hls.js').then(({ default: Hls }) => {
      if (destroyed) return;
      if (!Hls.isSupported()) {
        toast('This browser cannot play adaptive video.', 'err');
        return;
      }
      const h = new Hls({ capLevelToPlayerSize: true });
      h.on(Hls.Events.ERROR, (_e, data) => {
        if (data.fatal) toast('Video could not load. It may still be processing.', 'err');
      });
      h.loadSource(pb.src!);
      h.attachMedia(v);
      hls = h;
    });
    return () => {
      destroyed = true;
      hls?.destroy();
    };
  }, [pb?.src, isHls, toast]);

  const saveProgress = useCallback(
    (force = false) => {
      const v = videoRef.current;
      if (!v || !ep || !v.duration || !isFinite(v.duration)) return;
      const now = Date.now();
      if (!force && now - lastSave.current < 5000) return;
      lastSave.current = now;
      const row = {
        episodeId: ep.id,
        seriesId: ep.seriesId,
        positionSec: Math.floor(v.currentTime),
        durationSec: Math.floor(v.duration),
        completed: v.currentTime / v.duration > 0.95,
      };
      setProgressLocal({ ...row, updatedAt: new Date().toISOString() });
      void api.saveProgress(row);
    },
    [api, ep, setProgressLocal],
  );

  useEffect(() => () => saveProgress(true), [saveProgress]);

  const go = useCallback(
    (dir: 1 | -1) => {
      saveProgress(true);
      let j = idx + dir;
      while (siblings[j] && siblings[j].status === 'placeholder') j += dir;
      const target = siblings[j];
      if (!target) {
        toast(dir > 0 ? 'You’re caught up — more episodes are in production' : 'This is the first episode');
        return;
      }
      if (dir > 0) api.track('next_episode_start', { fromEpisodeId: siblings[idx]?.id ?? null, toEpisodeId: target.id, number: target.number });
      nav(`/watch/${target.id}`, { replace: true });
    },
    [idx, siblings, nav, toast, saveProgress, api],
  );

  // Keyboard: space play/pause, arrows switch episodes, c captions, f fullscreen, m mute
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest('input, textarea, select, [role="dialog"]')) return;
      const v = videoRef.current;
      if (e.key === ' ' || e.key === 'k') {
        e.preventDefault();
        if (v) v.paused ? void v.play() : v.pause();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        go(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        go(-1);
      } else if (e.key === 'c') setCc((x) => !x);
      else if (e.key === 'm') setMuted((x) => !x);
      else if (e.key === 'f') toggleFs();
      else if (e.key === 'Escape' && !document.fullscreenElement) nav(s ? `/series/${s.slug}` : '/');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = muted;
  }, [muted, pb]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    for (const t of Array.from(v.textTracks)) t.mode = cc ? 'showing' : 'hidden';
  }, [cc, pb]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      go(1);
      return;
    }
    const t = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(t);
  }, [countdown, go]);

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => setChrome(false), 3000);
    return () => clearTimeout(t);
  }, [playing, chrome]);

  function toggleFs() {
    const el = frameRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.().catch(() => toast('Fullscreen is not available here', 'err'));
  }

  if (!ep || !s) {
    return (
      <div className="flex min-h-screen items-center justify-center text-mute">
        Episode not found. <Link to="/" className="ml-2 text-gold underline">Home</Link>
      </div>
    );
  }

  const liked = likes.includes(ep.id);
  const saved = watchlist.includes(s.id);
  const resumeAt = progress.find((p) => p.episodeId === ep.id);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black">
      <div
        ref={frameRef}
        className="relative h-full w-full max-w-[calc(100vh*9/16)] overflow-hidden bg-night md:rounded-2xl md:h-[96vh]"
        onTouchStart={(e) => (touchY.current = e.touches[0].clientY)}
        onTouchEnd={(e) => {
          if (touchY.current === null) return;
          const dy = e.changedTouches[0].clientY - touchY.current;
          touchY.current = null;
          if (Math.abs(dy) > 70) go(dy < 0 ? 1 : -1);
        }}
        onMouseMove={() => setChrome(true)}
      >
        {pb?.allowed && pb.src ? (
          <video
            key={ep.id}
            ref={videoRef}
            src={isHls ? undefined : pb.src}
            className="h-full w-full object-cover"
            playsInline
            poster={EPISODE_ART[ep.id]?.poster}
            autoPlay
            preload="auto"
            aria-label={`${s.title}, episode ${ep.number}: ${ep.title}`}
            onClick={() => {
              const v = videoRef.current!;
              setChrome(true);
              v.paused ? void v.play() : v.pause();
            }}
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              setDur(v.duration);
              if (resumeAt && !resumeAt.completed && resumeAt.positionSec < v.duration - 1 && !params.get('trailer')) v.currentTime = resumeAt.positionSec;
              v.play().catch(() => setPlaying(false));
              api.track('episode_start', { episodeId: ep.id, seriesId: s.id, number: ep.number, resumed: !!resumeAt });
            }}
            onPlay={() => setPlaying(true)}
            onPause={() => {
              setPlaying(false);
              saveProgress(true);
            }}
            onTimeUpdate={(e) => {
              setTime(e.currentTarget.currentTime);
              saveProgress();
            }}
            onEnded={() => {
              saveProgress(true);
              api.track('episode_complete', { episodeId: ep.id, seriesId: s.id, number: ep.number });
              setChrome(true);
              setCountdown(3);
            }}
          >
            {pb.captionsUrl && <track kind="captions" src={pb.captionsUrl} srcLang="en" label="English" default />}
          </video>
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-gradient-to-b from-navy to-night p-8 text-center">
            {loading ? (
              <p className="text-mute">Loading…</p>
            ) : ep.status === 'placeholder' ? (
              <>
                <Icon name="film" className="h-10 w-10 text-mute" />
                <p className="font-display text-2xl">In development</p>
                <p className="text-sm text-mute">Episode {ep.number} has not been produced yet. No footage exists for it.</p>
              </>
            ) : pb && !pb.allowed && pb.reason === 'locked' ? (
              <>
                <Icon name="lock" className="h-10 w-10 text-amber" />
                <p className="font-display text-2xl">Episode {ep.number} is Premium</p>
                <p className="text-sm text-mute">Keep the light on — unlock to find out what happens next.</p>
                <Button size="lg" onClick={() => requireAuth('Sign in to unlock') && openPaywall({ episode: ep, series: s, onUnlocked: () => void load() })}>
                  Unlock episode
                </Button>
              </>
            ) : (
              <>
                <p className="font-display text-2xl">No video attached</p>
                <p className="text-sm text-mute">An administrator can attach footage in StudioOS → Content.</p>
              </>
            )}
          </div>
        )}

        {/* Top bar */}
        <div className={`pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent p-4 pt-[max(1rem,env(safe-area-inset-top))] transition-opacity ${chrome || !playing ? 'opacity-100' : 'opacity-0'}`}>
          <div className="pointer-events-auto flex items-center gap-3">
            <Link to={`/series/${s.slug}`} aria-label="Back to series" className="rounded-full bg-black/40 p-2">
              <Icon name="chevronLeft" />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{s.title}</p>
              <p className="truncate text-xs text-mute">
                Ep {ep.number} · {ep.title}
              </p>
            </div>
            {ep.status === 'demo' && <Pill tone="warn">Demo footage</Pill>}
          </div>
        </div>

        {/* Right rail */}
        <div className={`absolute bottom-28 right-3 flex flex-col items-center gap-4 transition-opacity ${chrome || !playing ? 'opacity-100' : 'opacity-0'}`}>
          <RailButton
            label={liked ? 'Unlike' : 'Like'}
            icon="heart"
            active={liked}
            onClick={async () => {
              if (!requireAuth('Sign in to like episodes')) return;
              setLikes(await api.toggleLike(ep.id));
            }}
          />
          <RailButton
            label={saved ? 'Saved' : 'Save'}
            icon="bookmark"
            active={saved}
            onClick={async () => {
              if (!requireAuth('Sign in to save series')) return;
              setWatchlist(await api.toggleWatchlist(s.id));
            }}
          />
          <RailButton label="Episodes" icon="list" onClick={() => setShowList(true)} />
          <RailButton label={cc ? 'Captions on' : 'Captions off'} icon="cc" active={cc} onClick={() => setCc(!cc)} />
          <RailButton label={muted ? 'Unmute' : 'Mute'} icon={muted ? 'mute' : 'volume'} onClick={() => setMuted(!muted)} />
          <RailButton label="Fullscreen" icon="expand" onClick={toggleFs} />
        </div>

        {/* Prev / next for pointer users */}
        <div className="absolute left-3 top-1/2 hidden -translate-y-1/2 flex-col gap-2 md:flex">
          <button onClick={() => go(-1)} aria-label="Previous episode" className="rounded-full bg-black/40 p-2 hover:bg-black/60">
            <Icon name="chevronUp" />
          </button>
          <button onClick={() => go(1)} aria-label="Next episode" className="rounded-full bg-black/40 p-2 hover:bg-black/60">
            <Icon name="chevronDown" />
          </button>
        </div>

        {/* Bottom controls */}
        {pb?.allowed && (
          <div className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pb-[max(1rem,env(safe-area-inset-bottom))] transition-opacity ${chrome || !playing ? 'opacity-100' : 'opacity-0'}`}>
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  const v = videoRef.current;
                  if (v) v.paused ? void v.play() : v.pause();
                }}
                aria-label={playing ? 'Pause' : 'Play'}
                className="rounded-full bg-amber p-2.5 text-night"
              >
                <Icon name={playing ? 'pause' : 'play'} filled className="h-5 w-5" />
              </button>
              <span className="w-10 text-xs tabular-nums text-mute">{fmtTime(time)}</span>
              <input
                type="range"
                min={0}
                max={dur || 0}
                step={0.1}
                value={time}
                aria-label="Seek"
                onChange={(e) => {
                  const v = videoRef.current;
                  if (v) v.currentTime = Number(e.target.value);
                }}
                className="h-1 flex-1 cursor-pointer accent-amber"
              />
              <span className="w-10 text-right text-xs tabular-nums text-mute">{fmtTime(dur)}</span>
            </div>
            <p className="mt-2 text-center text-[11px] text-mute md:hidden">Swipe up for the next episode</p>
          </div>
        )}

        {!playing && pb?.allowed && countdown === null && (
          <button
            onClick={() => void videoRef.current?.play()}
            aria-label="Play"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber/90 p-5 text-night glow-amber"
          >
            <Icon name="play" filled className="h-8 w-8" />
          </button>
        )}

        {countdown !== null && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/70 text-center" role="status">
            <p className="text-sm text-mute">Next episode in</p>
            <p className="font-display text-6xl text-gold">{countdown}</p>
            <div className="flex gap-2">
              <Button onClick={() => go(1)}>Play now</Button>
              <Button variant="ghost" onClick={() => setCountdown(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {showList && (
          <div className="absolute inset-x-0 bottom-0 max-h-[70%] overflow-y-auto rounded-t-3xl border-t border-line bg-navy/95 p-4 backdrop-blur" role="dialog" aria-label="Episodes">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-lg">Episodes</p>
              <button onClick={() => setShowList(false)} aria-label="Close episodes" className="p-1 text-mute">
                <Icon name="x" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {siblings.map((e) => (
                <button
                  key={e.id}
                  disabled={e.status === 'placeholder'}
                  onClick={() => {
                    setShowList(false);
                    nav(`/watch/${e.id}`, { replace: true });
                  }}
                  aria-label={`Episode ${e.number}${e.status === 'placeholder' ? ', in development' : ''}`}
                  className={`rounded-xl py-2.5 text-sm ${e.id === ep.id ? 'bg-amber text-night' : e.status === 'placeholder' ? 'bg-white/5 text-mute/40' : 'bg-white/10 hover:bg-white/20'}`}
                >
                  {e.number}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function RailButton({ label, icon, onClick, active }: { label: string; icon: string; onClick: () => void; active?: boolean }) {
  return (
    <button onClick={onClick} aria-label={label} aria-pressed={active} className="flex flex-col items-center gap-1 text-[10px] text-ink/90">
      <span className={`rounded-full p-2.5 ${active ? 'bg-amber/25 text-gold' : 'bg-black/40'}`}>
        <Icon name={icon} filled={active && (icon === 'heart' || icon === 'bookmark')} />
      </span>
      {label}
    </button>
  );
}
