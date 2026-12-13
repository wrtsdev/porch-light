import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Episode, MonetizationConfig, Series, UserProfile, ViewingProgress } from '../../shared/types';
import { DEFAULT_MONETIZATION } from '../../shared/monetization';
import type { PorchLightApi } from './api';
import { LocalApi } from './localApi';
import { HttpApi } from './httpApi';
import { captureAttribution } from './analytics';

declare const __PREVIEW__: boolean;

export function createApi(): PorchLightApi {
  const mode = import.meta.env.VITE_API_MODE ?? (__PREVIEW__ ? 'local' : 'http');
  return mode === 'http' ? new HttpApi() : new LocalApi();
}

interface PaywallState {
  episode: Episode;
  series: Series;
  onUnlocked?: () => void;
}

interface Ctx {
  api: PorchLightApi;
  ready: boolean;
  user: UserProfile | null;
  setUser: (u: UserProfile | null) => void;
  series: Series[];
  episodes: Episode[];
  progress: ViewingProgress[];
  watchlist: string[];
  likes: string[];
  config: MonetizationConfig;
  reload: () => Promise<void>;
  setWatchlist: (w: string[]) => void;
  setLikes: (l: string[]) => void;
  setProgressLocal: (p: ViewingProgress) => void;
  toast: (msg: string, tone?: 'ok' | 'err') => void;
  toasts: { id: number; msg: string; tone: 'ok' | 'err' }[];
  paywall: PaywallState | null;
  openPaywall: (p: PaywallState | null) => void;
  authOpen: string | null;
  requireAuth: (reason: string) => boolean;
  closeAuth: () => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children, api: injected }: { children: ReactNode; api?: PorchLightApi }) {
  const api = useMemo(() => injected ?? createApi(), [injected]);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [series, setSeries] = useState<Series[]>([]);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [progress, setProgress] = useState<ViewingProgress[]>([]);
  const [watchlist, setWatchlist] = useState<string[]>([]);
  const [likes, setLikes] = useState<string[]>([]);
  const [config, setConfig] = useState<MonetizationConfig>(DEFAULT_MONETIZATION);
  const [toasts, setToasts] = useState<Ctx['toasts']>([]);
  const [paywall, setPaywall] = useState<PaywallState | null>(null);
  const openPaywall = useCallback(
    (p: PaywallState | null) => {
      if (p) api.track('paid_intent_click', { episodeId: p.episode.id, number: p.episode.number });
      setPaywall(p);
    },
    [api],
  );
  const [authOpen, setAuthOpen] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [u, s, e, c] = await Promise.all([api.getSession(), api.listSeries(), api.listEpisodes(), api.getConfig()]);
    setUser(u);
    setSeries(s);
    setEpisodes(e);
    setConfig(c);
    const [p, w, l] = await Promise.all([api.listProgress(), api.listWatchlist(), api.listLikes()]);
    setProgress(p);
    setWatchlist(w);
    setLikes(l);
  }, [api]);

  useEffect(() => {
    captureAttribution();
    reload()
      .catch(() => undefined)
      .finally(() => setReady(true));
    api.track('app_open');
  }, [api, reload]);

  const toast = useCallback((msg: string, tone: 'ok' | 'err' = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const requireAuth = useCallback(
    (reason: string) => {
      if (user) return true;
      setAuthOpen(reason);
      return false;
    },
    [user],
  );

  const setProgressLocal = useCallback((p: ViewingProgress) => {
    setProgress((list) => [...list.filter((x) => x.episodeId !== p.episodeId), p]);
  }, []);

  const value: Ctx = {
    api,
    ready,
    user,
    setUser,
    series,
    episodes,
    progress,
    watchlist,
    likes,
    config,
    reload,
    setWatchlist,
    setLikes,
    setProgressLocal,
    toast,
    toasts,
    paywall,
    openPaywall,
    authOpen,
    requireAuth,
    closeAuth: () => setAuthOpen(null),
  };
  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp outside provider');
  return c;
}

export function errMsg(e: unknown) {
  return e instanceof Error ? e.message : 'Something went wrong';
}
