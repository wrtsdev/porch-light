import { useState } from 'react';
import { PIPELINE_STAGES, type PipelineStage, type ProductionTask } from '../../../shared/types';
import { CTL_ID } from '../../../shared/seed';
import { uid } from '../../lib/api';
import { errMsg, useApp } from '../../lib/store';
import { Button, Field, Icon, Modal, inputCls } from '../../components/ui';
import { useResource } from './useResource';

const LABEL: Record<PipelineStage, string> = {
  concept: 'Concept',
  script: 'Script',
  storyboard: 'Storyboard',
  generation: 'Generation',
  editing: 'Editing',
  review: 'Review',
  approved: 'Approved',
  published: 'Published',
};

export default function Pipeline() {
  const { episodes, series, api, reload, toast } = useApp();
  const tasks = useResource('tasks');
  const [edit, setEdit] = useState<ProductionTask | null>(null);
  const [seriesFilter, setSeriesFilter] = useState(series[0]?.id ?? CTL_ID);
  const eps = episodes.filter((e) => e.seriesId === seriesFilter);

  async function moveTask(t: ProductionTask, dir: 1 | -1) {
    const i = PIPELINE_STAGES.indexOf(t.stage) + dir;
    if (i < 0 || i >= PIPELINE_STAGES.length) return;
    await tasks.save({ ...t, stage: PIPELINE_STAGES[i] }, `Moved to ${LABEL[PIPELINE_STAGES[i]]}`);
  }
  async function moveEpisodeStage(epId: string, stage: PipelineStage) {
    const ep = episodes.find((e) => e.id === epId);
    if (!ep) return;
    if (stage === 'published' && ep.status === 'placeholder') {
      toast('Attach footage before marking an episode published.', 'err');
      return;
    }
    try {
      await api.saveEpisode({ ...ep, stage });
      await reload();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">Production pipeline</h2>
          <p className="text-sm text-mute">Concept → Script → Storyboard → Generation → Editing → Review → Approved → Published</p>
        </div>
        <div className="flex gap-2">
          <select className={`${inputCls} w-auto`} value={seriesFilter} onChange={(e) => setSeriesFilter(e.target.value)} aria-label="Series">
            {series.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
          <Button
            onClick={() => setEdit({ id: uid('tsk'), seriesId: seriesFilter, episodeId: null, title: '', stage: 'concept', assignee: '', dueDate: null, notes: '' })}
          >
            <Icon name="plus" className="h-4 w-4" /> Task
          </Button>
        </div>
      </div>

      <div className="mb-6 rounded-2xl border border-line p-4">
        <p className="mb-2 text-sm text-mute">Episodes by stage ({eps.length})</p>
        <div className="flex h-3 overflow-hidden rounded-full bg-white/5">
          {PIPELINE_STAGES.map((st, i) => {
            const n = eps.filter((e) => e.stage === st).length;
            return n ? <div key={st} title={`${LABEL[st]}: ${n}`} style={{ width: `${(n / Math.max(1, eps.length)) * 100}%`, opacity: 0.35 + (i / 8) * 0.65 }} className="bg-amber" /> : null;
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-xs text-mute">
          {PIPELINE_STAGES.map((st) => (
            <span key={st}>
              {LABEL[st]}: <b className="text-ink">{eps.filter((e) => e.stage === st).length}</b>
            </span>
          ))}
        </div>
      </div>

      <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-4">
        {PIPELINE_STAGES.map((st) => {
          const col = tasks.items.filter((t) => t.stage === st && t.seriesId === seriesFilter);
          const stageEps = eps.filter((e) => e.stage === st);
          return (
            <section key={st} className="w-64 shrink-0 rounded-2xl border border-line bg-panel/40 p-3" aria-label={LABEL[st]}>
              <h3 className="mb-2 flex items-center justify-between text-sm font-semibold">
                {LABEL[st]} <span className="text-xs text-mute">{col.length}</span>
              </h3>
              <ul className="space-y-2">
                {col.map((t) => {
                  const ep = episodes.find((e) => e.id === t.episodeId);
                  return (
                    <li key={t.id} className="rounded-xl border border-line bg-night/60 p-3 text-sm">
                      <button className="text-left font-medium hover:text-gold" onClick={() => setEdit(t)}>
                        {t.title}
                      </button>
                      <p className="mt-1 text-xs text-mute">
                        {t.assignee || 'Unassigned'}
                        {ep && ` · Ep ${ep.number}`}
                        {t.dueDate && ` · due ${t.dueDate}`}
                      </p>
                      {t.notes && <p className="mt-1 text-xs text-gold/80">{t.notes}</p>}
                      <div className="mt-2 flex justify-between">
                        <button className="text-xs text-mute hover:text-ink disabled:opacity-30" disabled={st === 'concept'} onClick={() => moveTask(t, -1)} aria-label="Move back">
                          ← Back
                        </button>
                        <button className="text-xs text-mute hover:text-ink disabled:opacity-30" disabled={st === 'published'} onClick={() => moveTask(t, 1)} aria-label="Advance">
                          Advance →
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {stageEps.length > 0 && (
                <details className="mt-3 text-xs text-mute">
                  <summary className="cursor-pointer">{stageEps.length} episode(s) at this stage</summary>
                  <ul className="mt-2 space-y-1">
                    {stageEps.slice(0, 40).map((e) => (
                      <li key={e.id} className="flex items-center justify-between gap-1">
                        <span className="truncate">
                          {e.number}. {e.title}
                        </span>
                        <select
                          aria-label={`Stage for episode ${e.number}`}
                          className="rounded bg-night px-1 text-[11px]"
                          value={e.stage}
                          onChange={(x) => moveEpisodeStage(e.id, x.target.value as PipelineStage)}
                        >
                          {PIPELINE_STAGES.map((s) => (
                            <option key={s} value={s}>
                              {LABEL[s]}
                            </option>
                          ))}
                        </select>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </section>
          );
        })}
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit && tasks.items.some((t) => t.id === edit.id) ? 'Edit task' : 'New task'}>
        {edit && (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!edit.title.trim()) return toast('Title is required', 'err');
              if (await tasks.save(edit)) setEdit(null);
            }}
          >
            <Field label="Title">
              <input className={inputCls} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} required />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Stage">
                <select className={inputCls} value={edit.stage} onChange={(e) => setEdit({ ...edit, stage: e.target.value as PipelineStage })}>
                  {PIPELINE_STAGES.map((s) => (
                    <option key={s} value={s}>
                      {LABEL[s]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Episode">
                <select className={inputCls} value={edit.episodeId ?? ''} onChange={(e) => setEdit({ ...edit, episodeId: e.target.value || null })}>
                  <option value="">Series-level</option>
                  {eps.map((ep) => (
                    <option key={ep.id} value={ep.id}>
                      Ep {ep.number} · {ep.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Assignee">
                <input className={inputCls} value={edit.assignee} onChange={(e) => setEdit({ ...edit, assignee: e.target.value })} />
              </Field>
              <Field label="Due date">
                <input type="date" className={inputCls} value={edit.dueDate ?? ''} onChange={(e) => setEdit({ ...edit, dueDate: e.target.value || null })} />
              </Field>
            </div>
            <Field label="Notes">
              <textarea className={inputCls} rows={3} value={edit.notes} onChange={(e) => setEdit({ ...edit, notes: e.target.value })} />
            </Field>
            <div className="flex justify-between">
              {tasks.items.some((t) => t.id === edit.id) ? (
                <Button type="button" variant="danger" onClick={async () => { await tasks.remove(edit.id); setEdit(null); }}>
                  Delete
                </Button>
              ) : (
                <span />
              )}
              <Button type="submit">Save task</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
