import { BrowserRouter, HashRouter, Route, Routes } from 'react-router-dom';
import { AppProvider, type createApi } from './lib/store';
import { Shell } from './components/Shell';
import Home from './pages/Home';
import Discover from './pages/Discover';
import SeriesDetail from './pages/SeriesDetail';
import Player from './pages/Player';
import Profile from './pages/Profile';
import Studio from './pages/studio/Studio';

declare const __PREVIEW__: boolean;

export function AppRoutes() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/discover" element={<Discover />} />
        <Route path="/series/:slug" element={<SeriesDetail />} />
        <Route path="/watch/:episodeId" element={<Player />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/studio/*" element={<Studio />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Shell>
  );
}

export default function App({ api }: { api?: ReturnType<typeof createApi> }) {
  // Hash routing inside the single-file preview; clean URLs (SEO) in production.
  const Router = __PREVIEW__ ? HashRouter : BrowserRouter;
  return (
    <AppProvider api={api}>
      <Router>
        <AppRoutes />
      </Router>
    </AppProvider>
  );
}
