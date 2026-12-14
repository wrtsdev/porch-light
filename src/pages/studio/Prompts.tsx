import { useMemo, useState } from 'react';
import type { GenerationPrompt } from '../../../shared/types';
import { EP1_SHOTS, SERIES_BIBLE } from '../../../shared/seed';
import { uid } from '../../lib/api';
import { useApp } from '../../lib/store';
import { Button, Field, Icon, Modal, Pill, inputCls } from '../../components/ui';
import { useResource } from './useResource';

const KINDS: GenerationPrompt['kind'][] = ['character', 'scene', 'shot', 'voice', 'script', 'marketing'];

/** Provider-independent adapters. None call external APIs in this build. */
export const PROVIDERS = [
  { id: 'chatgpt-images', name: 'ChatGPT (stills)', status: 'manual export' },
  { id: 'openart', name: 'OpenArt', status: 'manual export' },
  { id: 'seedance', name: 'Seedance', status: 'planned' },
  { id: 'kling', name: 'Kling', status: 'planned' },
  { id: 'veo', name: 'Veo', status: 'planned' },
  { id: 'minimax', name: 'MiniMax', status: 'planned' },
  { id: 'elevenlabs', name: 'ElevenLabs', status: 'planned' },
  { id: 'any-video', name: 'Any video model', status: 'manual export' },
] as const;

export default function Prompts() {
  const { series, toast } = useApp();
  const prompts = useResource('prompts');
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<string>('all');
  const [edit, setEdit] = useState<GenerationPrompt | null>(null);

  const list = useMemo(
    () =>
      prompts.items.filter(
        (p) => (kind === 'all' || p.kind === kind) && `${p.title} ${p.body} ${p.tags.join(' ')}`.toLowerCase().includes(q.toLowerCase()),
      ),
    [prompts.items, q, kind],
  );

  function exportAll() {
    const lines = list.map((p) => `## ${p.title}\nKind: ${p.kind} · Provider: ${p.provider} · Tags: ${p.tags.join(', ')}\n\n${p.body}\n`);
    const blob = new Blob([`# Porch Light prompt library export\n\n${lines.join('\n')}`], { type: 'text/markdown' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'porchlight-prompts.md';
    a.click();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">Prompt library</h2>
          <p className="text-sm text-mute">Store, edit and export production prompts. Nothing here calls a paid AI service.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportAll}>
            Export .md
          </Button>
          <Button onClick={() => setEdit({ id: uid('prm'), seriesId: series[0]?.id ?? null, title: '', kind: 'shot', provider: 'any-video', body: '', tags: [], updatedAt: new Date().toISOString() })}>
            <Icon name="plus" className="h-4 w-4" /> Prompt
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input className={`${inputCls} max-w-xs`} placeholder="Search prompts" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search prompts" />
        <select className={`${inputCls} w-auto`} value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Kind">
          <option value="all">All kinds</option>
          {KINDS.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {list.map((p) => (
          <article key={p.id} className="rounded-2xl border border-line bg-panel/40 p-4">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-medium">{p.title}</h3>
              <Pill>{p.kind}</Pill>
            </div>
            <p className="mt-1 text-xs text-mute">
              {p.provider} · {p.tags.join(', ')}
            </p>
            <p className="mt-2 line-clamp-4 text-sm text-ink/85">{p.body}</p>
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard?.writeText(p.body); toast('Copied'); }}>
                Copy
              </Button>
              <Button size="sm" variant="outline" onClick={() => setEdit(structuredClone(p))}>
                Edit
              </Button>
            </div>
          </article>
        ))}
      </div>

      <section className="rounded-2xl border border-line p-4">
        <h3 className="mb-2 font-semibold">Series bible — Chasing the Light</h3>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {Object.entries(SERIES_BIBLE).map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs uppercase tracking-wider text-gold">{k.replace(/([A-Z])/g, ' $1')}</dt>
              <dd className="text-mute">{v}</dd>
            </div>
          ))}
        </dl>
        <h3 className="mb-2 mt-5 font-semibold">Episode 01 shot list (65 s)</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] text-left text-xs">
            <thead className="text-mute">
              <tr>
                <th className="p-2">Time</th>
                <th className="p-2">Shot</th>
                <th className="p-2">Visual / action</th>
                <th className="p-2">Dialogue / sound</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {EP1_SHOTS.map((s) => (
                <tr key={s.shot}>
                  <td className="p-2 tabular-nums">{s.time}</td>
                  <td className="p-2">{s.shot}</td>
                  <td className="p-2 text-ink/85">{s.action}</td>
                  <td className="p-2 text-mute">{s.audio}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-2xl border border-line p-4">
        <h3 className="mb-2 font-semibold">AI provider adapters</h3>
        <p className="mb-3 text-sm text-mute">
          Provider-independent interface (<code>server/providers.ts</code>). No integration is live: prompts are exported and finished files are imported manually. No generation credits are spent without authorization.
        </p>
        <div className="flex flex-wrap gap-2">
          {PROVIDERS.map((p) => (
            <Pill key={p.id} tone={p.status === 'manual export' ? 'amber' : 'default'}>
              {p.name}: {p.status}
            </Pill>
          ))}
        </div>
      </section>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.title || 'New prompt'} wide>
        {edit && (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!edit.title.trim() || !edit.body.trim()) return toast('Title and prompt are required', 'err');
              if (await prompts.save({ ...edit, updatedAt: new Date().toISOString() })) setEdit(null);
            }}
          >
            <Field label="Title">
              <input className={inputCls} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
            </Field>
            <Field label="Kind">
              <select className={inputCls} value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as GenerationPrompt['kind'] })}>
                {KINDS.map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
            </Field>
            <Field label="Target provider">
              <select className={inputCls} value={edit.provider} onChange={(e) => setEdit({ ...edit, provider: e.target.value })}>
                {PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Tags (comma-separated)">
              <input className={inputCls} value={edit.tags.join(', ')} onChange={(e) => setEdit({ ...edit, tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Prompt">
                <textarea className={inputCls} rows={8} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} />
              </Field>
            </div>
            <div className="flex justify-between sm:col-span-2">
              {prompts.items.some((p) => p.id === edit.id) ? (
                <Button type="button" variant="danger" onClick={async () => { await prompts.remove(edit.id); setEdit(null); }}>
                  Delete
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit">Save prompt</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
