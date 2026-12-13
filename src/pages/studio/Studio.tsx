import { NavLink, Route, Routes } from 'react-router-dom';
import { useApp } from '../../lib/store';
import { useSeo } from '../../lib/seo';
import { AuthForm } from '../../components/Shell';
import { Icon } from '../../components/ui';
import Dashboard from './Dashboard';
import Pipeline from './Pipeline';
import Content from './Content';
import Casting from './Casting';
import Prompts from './Prompts';
import Economics from './Economics';
import Marketing from './Marketing';
import Settings from './Settings';

const TABS = [
  { to: '/studio', label: 'Dashboard', icon: 'chart' },
  { to: '/studio/pipeline', label: 'Pipeline', icon: 'kanban' },
  { to: '/studio/content', label: 'Content', icon: 'film' },
  { to: '/studio/casting', label: 'Casting', icon: 'users' },
  { to: '/studio/prompts', label: 'Prompts', icon: 'spark' },
  { to: '/studio/economics', label: 'Economics', icon: 'dollar' },
  { to: '/studio/marketing', label: 'Marketing', icon: 'megaphone' },
  { to: '/studio/settings', label: 'Settings', icon: 'shield' },
];

export default function Studio() {
  const { user } = useApp();
  useSeo('StudioOS — Porch Light Studios', 'Internal production management.');
  if (!user) {
    return (
      <div className="mx-auto max-w-md py-8">
        <h1 className="mb-2 font-display text-3xl">StudioOS</h1>
        <p className="mb-6 text-sm text-mute">Staff sign-in required.</p>
        <AuthForm />
      </div>
    );
  }
  if (!user.roles.some((r) => r === 'admin' || r === 'producer' || r === 'analyst')) {
    return (
      <div className="py-20 text-center">
        <Icon name="lock" className="mx-auto h-8 w-8 text-mute" />
        <p className="mt-3 font-display text-2xl">Not authorized</p>
        <p className="text-sm text-mute">StudioOS is limited to Porch Light Studios staff.</p>
      </div>
    );
  }
  return (
    <div className="fade-in">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="font-display text-3xl">
          Studio<span className="text-amber">OS</span>
        </h1>
        <span className="text-xs text-mute">Signed in as {user.displayName} · {user.roles.join(', ')}</span>
      </div>
      <nav className="no-scrollbar -mx-4 mb-5 flex gap-1 overflow-x-auto px-4" aria-label="StudioOS sections">
        {TABS.map((t) => (
          <NavLink
            key={t.label}
            to={t.to}
            end
            className={({ isActive }) => `flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-sm ${isActive ? 'bg-amber text-night' : 'bg-white/5 text-mute hover:text-ink'}`}
          >
            <Icon name={t.icon} className="h-4 w-4" />
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Dashboard />} />
        <Route path="pipeline" element={<Pipeline />} />
        <Route path="content" element={<Content />} />
        <Route path="casting" element={<Casting />} />
        <Route path="prompts" element={<Prompts />} />
        <Route path="economics" element={<Economics />} />
        <Route path="marketing" element={<Marketing />} />
        <Route path="settings" element={<Settings />} />
      </Routes>
    </div>
  );
}
