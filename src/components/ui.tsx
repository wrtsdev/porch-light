import { useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import type { ContentStatus } from '../../shared/types';

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'outline' | 'danger'; size?: 'sm' | 'md' | 'lg' }) {
  const v = {
    primary: 'bg-amber text-night hover:bg-gold font-semibold',
    ghost: 'bg-white/5 text-ink hover:bg-white/10',
    outline: 'border border-line text-ink hover:border-amber/60 hover:text-gold',
    danger: 'bg-red-500/15 text-red-200 hover:bg-red-500/25',
  }[variant];
  const s = { sm: 'px-3 py-1.5 text-sm', md: 'px-4 py-2.5 text-sm', lg: 'px-6 py-3 text-base' }[size];
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-full transition disabled:opacity-40 disabled:cursor-not-allowed ${v} ${s} ${className}`}
    />
  );
}

export function StatusBadge({ status }: { status: ContentStatus }) {
  const map = {
    published: ['Published', 'bg-emerald-400/15 text-emerald-200'],
    demo: ['Demo footage', 'bg-sky-400/15 text-sky-200'],
    placeholder: ['In development', 'bg-white/10 text-mute'],
  } as const;
  const [label, cls] = map[status];
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{label}</span>;
}

export function Pill({ children, tone = 'default' }: { children: ReactNode; tone?: 'default' | 'amber' | 'warn' }) {
  const cls = {
    default: 'bg-white/8 text-mute border border-white/10',
    amber: 'bg-amber/15 text-gold border border-amber/30',
    warn: 'bg-orange-400/10 text-orange-200 border border-orange-300/25',
  }[tone];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{children}</span>;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && ref.current) {
        const f = ref.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    setTimeout(() => ref.current?.querySelector<HTMLElement>('input, button')?.focus(), 30);
    return () => {
      document.removeEventListener('keydown', onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className={`fade-in max-h-[92vh] w-full overflow-y-auto rounded-t-3xl border border-line bg-navy p-5 shadow-2xl sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'}`}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="font-display text-xl text-ink">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1 text-mute hover:text-ink">
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-mute/80">{hint}</span>}
    </label>
  );
}

export const inputCls =
  'w-full rounded-xl border border-line bg-night/60 px-3 py-2 text-ink placeholder:text-mute/60 focus:border-amber/70 focus:outline-none';

const PATHS: Record<string, string> = {
  home: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z',
  search: 'M11 4a7 7 0 105.3 11.6L21 20M11 4a7 7 0 010 14',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zm-7 9a7 7 0 0114 0',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h4v16H7zM13 4h4v16h-4z',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  heart: 'M12 20s-7-4.4-9-9a5 5 0 019-3 5 5 0 019 3c-2 4.6-9 9-9 9z',
  lock: 'M6 10V8a6 6 0 1112 0v2M5 10h14v11H5z',
  x: 'M6 6l12 12M18 6L6 18',
  chevronLeft: 'M15 5l-7 7 7 7',
  chevronUp: 'M5 15l7-7 7 7',
  chevronDown: 'M5 9l7 7 7-7',
  cc: 'M3 5h18v14H3zM10 10a2 2 0 100 4M17 10a2 2 0 100 4',
  expand: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  list: 'M4 6h16M4 12h16M4 18h16',
  studio: 'M3 7h18v13H3zM3 7l3-4h12l3 4M8 12l3 2-3 2z',
  coin: 'M12 3a9 9 0 100 18 9 9 0 000-18zm0 4v10M9 9h4.5a1.5 1.5 0 010 3h-3a1.5 1.5 0 000 3H15',
  share: 'M4 12v7h16v-7M12 3v13M7 8l5-5 5 5',
  plus: 'M12 5v14M5 12h14',
  volume: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 010 6',
  mute: 'M4 9h4l5-4v14l-5-4H4zM17 9l4 6M21 9l-4 6',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  film: 'M4 4h16v16H4zM8 4v16M16 4v16M4 8h4M4 16h4M16 8h4M16 16h4',
  users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21a7 7 0 0114 0M17 11a3 3 0 100-6M22 21a5 5 0 00-6-5',
  kanban: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v6h-4z',
  spark: 'M12 2l2 7 7 3-7 3-2 7-2-7-7-3 7-3z',
  dollar: 'M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6',
  megaphone: 'M3 11v2a1 1 0 001 1h2l5 4V6L6 10H4a1 1 0 00-1 1zM15 8a5 5 0 010 8M18 5a9 9 0 010 14',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
};

export function Icon({ name, className = 'h-5 w-5', filled }: { name: keyof typeof PATHS | string; className?: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name] ?? ''} />
    </svg>
  );
}

export function SampleDataBanner({ children }: { children?: ReactNode }) {
  return (
    <div role="note" className="mb-4 flex items-start gap-2 rounded-2xl border border-orange-300/25 bg-orange-400/10 px-4 py-3 text-sm text-orange-100">
      <Icon name="chart" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>{children ?? 'SAMPLE DATA — illustrative figures for layout and logic testing. Not real business results.'}</span>
    </div>
  );
}

export function fmtTime(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
