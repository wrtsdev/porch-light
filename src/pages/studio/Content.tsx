import { useEffect, useState } from 'react';
import type { AccessTier, ContentStatus, Episode, PipelineStage, Series } from '../../../shared/types';
import { PIPELINE_STAGES } from '../../../shared/types';
import { defaultAccessFor } from '../../../shared/monetization';
import { uid } from '../../lib/api';
import { errMsg, useApp } from '../../lib/store';
import { validateUpload } from '../../lib/mediaStore';
import { CoverArt } from '../../components/CoverArt';
import { Button, Field, Icon, Modal, Pill, StatusBadge, fmtTime, inputCls } from '../../components/ui';

const MOTIFS: Series['art']['motif'][] = ['beam', 'city', 'rose', 'star', 'moon', 'lamp'];

function newSeries(): Series {
  return {
    id: uid('ser'),
    slug: '',
    title: '',
    tagline: '',
    synopsis: '',
    genres: [],
    contentRating: 'TV-14',
    status: 'placeholder',
    featured: false,
    archived: false,
    art: { from: '#0b1020', to: '#1c1f26', glow: '#f5b544', motif: 'lamp' },
    seasonPriceCredits: 400,
    provisional: true,
    createdAt: new Date().toISOString(),
    trendingScore: 50,
    releasedAt: new Date().toISOString().slice(0, 10),
  };
}

export default function Content() {
  const { api, reload, toast, config } = useApp();
  const [all, setAll] = useState<Series[] | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [editSeries, setEditSeries] = useState<Series | null>(null);
  const [editEp, setEditEp] = useState<Episode | null>(null);
  const [eps, setEps] = useState<Episode[]>([]);
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState<{ epId: string; phase: 'uploading' | 'processing'; pct: number; label?: string; failed?: boolean } | null>(null);
  const [svc, setSvc] = useState<'bunny' | 'local'>('local');

  async function load(select?: string) {
    const s = await api.listSeries({ includeArchived: true });
    setAll(s);
    const id = select ?? selId ?? s[0]?.id ?? null;
    setSelId(id);
    if (id) setEps(await api.listEpisodes(id));
    await reload();
  }
  useEffect(() => {
    api.getVideoService().then((v) => setSvc(v.provider)).catch(() => undefined);
  }, [api]);

  async function watchEncoding(epId: string, assetId: string) {
    for (let i = 0; i < 360; i++) {
      try {
        const s = await api.mediaStatus(assetId);
        setUpload({ epId, phase: 'processing', pct: s.encodeProgress, label: s.label, failed: s.failed });
        if (s.ready) {
          toast('Video is ready to stream');
          setUpload(null);
          return;
        }
        if (s.failed) return;
      } catch {
        /* keep polling */
      }
      await new Promise((r) => setTimeout(r, 5000));
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (all === null) return <p className="text-mute">Loading…</p>;
  const sel = all.find((s) => s.id === selId) ?? null;

  async function saveSeries(s: Series) {
    try {
      const saved = await api.saveSeries(s);
      setEditSeries(null);
      toast('Series saved');
      await load(saved.id);
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  }
  async function saveEp(e: Episode) {
    try {
      await api.saveEpisode(e);
      setEditEp(null);
      toast('Episode saved');
      await load();
    } catch (x) {
      toast(errMsg(x), 'err');
    }
  }
  async function attach(ep: Episode, file: File | undefined) {
    if (!file) return;
    const err = validateUpload(file, 'video');
    if (err) return toast(err, 'err');
    setBusy(true);
    setUpload({ epId: ep.id, phase: 'uploading', pct: 0 });
    try {
      const res = await api.attachVideo(ep.id, file, (p) => setUpload({ epId: ep.id, ...p }));
      toast(`Uploaded ${file.name} to Ep ${ep.number}`);
      await load();
      if (res.pendingAssetId) void watchEncoding(ep.id, res.pendingAssetId);
      else setUpload(null);
    } catch (x) {
      toast(errMsg(x), 'err');
      setUpload(null);
    } finally {
      setBusy(false);
    }
  }
  async function captions(ep: Episode, file: File | undefined) {
    if (!file) return;
    if (file.size > 200_000) return toast('Caption file too large', 'err');
    try {
      await api.attachCaptions(ep.id, await file.text());
      toast('Captions attached');
      await load();
    } catch (x) {
      toast(errMsg(x), 'err');
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <aside>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-xl">Series</h2>
          <Button size="sm" onClick={() => setEditSeries(newSeries())}>
            <Icon name="plus" className="h-4 w-4" /> New
          </Button>
        </div>
        <ul className="space-y-2">
          {all.map((s) => (
            <li key={s.id}>
              <button
                onClick={() => load(s.id)}
                className={`flex w-full items-center gap-3 rounded-2xl border p-2 text-left ${s.id === selId ? 'border-amber/60 bg-amber/5' : 'border-line hover:border-amber/30'}`}
              >
                <CoverArt series={s} showTitle={false} className="h-16 w-9 shrink-0 rounded-lg" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{s.title || 'Untitled'}</span>
                  <span className="flex flex-wrap gap-1 pt-1">
                    <StatusBadge status={s.status} />
                    {s.archived && <Pill>Archived</Pill>}
                    {s.featured && <Pill tone="amber">Featured</Pill>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {sel && (
        <section>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl">{sel.title}</h2>
              <p className="text-sm text-mute">
                /{sel.slug} · {sel.genres.join(', ')} · {sel.contentRating} · season {sel.seasonPriceCredits} cr
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditSeries(structuredClone(sel))}>
                Edit series
              </Button>
              <Button size="sm" variant="ghost" onClick={() => saveSeries({ ...sel, featured: !sel.featured })}>
                {sel.featured ? 'Unfeature' : 'Feature'}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => saveSeries({ ...sel, archived: !sel.archived })}>
                {sel.archived ? 'Restore' : 'Archive'}
              </Button>
            </div>
          </div>

          <div className="mt-5 flex items-center justify-between">
            <h3 className="font-semibold">Episodes ({eps.length})</h3>
            <Button
              size="sm"
              onClick={() => {
                const n = (eps.at(-1)?.number ?? 0) + 1;
                setEditEp({
                  id: uid('ep'),
                  seriesId: sel.id,
                  season: 1,
                  number: n,
                  title: `Episode ${String(n).padStart(2, '0')}`,
                  logline: '',
                  durationSec: 60,
                  status: 'placeholder',
                  stage: 'concept',
                  access: defaultAccessFor(n, config),
                  priceCredits: config.defaultEpisodeCredits,
                  provisional: true,
                });
              }}
            >
              <Icon name="plus" className="h-4 w-4" /> Episode
            </Button>
          </div>
          {upload && (
            <div className="mt-3 rounded-2xl border border-amber/30 bg-amber/5 p-3 text-sm" role="status" aria-live="polite">
              <p>
                Ep {eps.find((e) => e.id === upload.epId)?.number}:{' '}
                {upload.failed
                  ? `Video service reported: ${upload.label}. Try uploading again.`
                  : upload.phase === 'uploading'
                    ? `Uploading… ${upload.pct}%`
                    : `${upload.label ?? 'Processing'}… ${upload.pct}% (you can leave this page; it keeps going)`}
              </p>
              <div className="mt-2 h-1.5 rounded-full bg-white/10">
                <div className={`h-1.5 rounded-full ${upload.failed ? 'bg-red-400' : 'bg-amber'}`} style={{ width: `${upload.pct}%` }} />
              </div>
            </div>
          )}
          <div className="mt-3 overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="bg-white/5 text-left text-xs uppercase tracking-wider text-mute">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">Title</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Access</th>
                  <th className="p-3">Media</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {eps.map((e) => (
                  <tr key={e.id}>
                    <td className="p-3 font-display text-gold">{e.number}</td>
                    <td className="p-3">
                      <p className="font-medium">{e.title}</p>
                      <p className="text-xs text-mute">
                        {fmtTime(e.durationSec)} · {e.stage}
                        {e.provisional && ' · provisional'}
                      </p>
                    </td>
                    <td className="p-3">
                      <StatusBadge status={e.status} />
                    </td>
                    <td className="p-3 text-xs">{e.access === 'free' ? 'Free' : `Premium · ${e.priceCredits} cr`}</td>
                    <td className="p-3 text-xs text-mute">
                      {upload?.epId === e.id ? (upload.phase === 'uploading' ? `Uploading ${upload.pct}%` : upload.label ?? 'Processing') : e.videoAssetId ? 'Imported video' : e.videoUrl?.startsWith('demo://') ? 'Demo clip' : e.videoUrl ? 'Remote URL' : '—'}
                      {e.captionsVtt ? ' · CC' : ''}
                    </td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <label className="cursor-pointer rounded-full bg-white/5 px-3 py-1.5 text-xs hover:bg-white/10">
                          Attach video
                          <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" disabled={busy} onChange={(x) => { void attach(e, x.target.files?.[0]); x.target.value = ''; }} />
                        </label>
                        <label className="cursor-pointer rounded-full bg-white/5 px-3 py-1.5 text-xs hover:bg-white/10">
                          Captions
                          <input type="file" accept=".vtt,text/vtt" className="sr-only" onChange={(x) => captions(e, x.target.files?.[0])} />
                        </label>
                        <button className="rounded-full bg-white/5 px-3 py-1.5 text-xs hover:bg-white/10" onClick={() => setEditEp(structuredClone(e))}>
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-mute">
            {api.mode === 'local'
              ? 'Demo mode: imported videos are stored in this browser (IndexedDB) and never uploaded. Accepted: MP4, WebM, MOV up to 500 MB.'
              : svc === 'bunny'
                ? 'Videos upload straight to Bunny Stream, which encodes them for adaptive streaming (usually a minute or two). Accepted: MP4, WebM, MOV.'
                : 'Video service not set up: uploads go to this server (testing only, up to 500 MB). Set up Bunny Stream in Settings.'}{' '}
            Captions: WebVTT.
          </p>
        </section>
      )}

      <Modal open={!!editSeries} onClose={() => setEditSeries(null)} title={editSeries?.title ? `Edit ${editSeries.title}` : 'New series'} wide>
        {editSeries && (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void saveSeries(editSeries);
            }}
          >
            <Field label="Title">
              <input className={inputCls} value={editSeries.title} onChange={(e) => setEditSeries({ ...editSeries, title: e.target.value })} required maxLength={80} />
            </Field>
            <Field label="URL slug" hint="Leave blank to generate from title">
              <input className={inputCls} value={editSeries.slug} pattern="[a-z0-9-]*" onChange={(e) => setEditSeries({ ...editSeries, slug: e.target.value.toLowerCase() })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Tagline">
                <input className={inputCls} value={editSeries.tagline} onChange={(e) => setEditSeries({ ...editSeries, tagline: e.target.value })} maxLength={140} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Synopsis">
                <textarea className={inputCls} rows={4} value={editSeries.synopsis} onChange={(e) => setEditSeries({ ...editSeries, synopsis: e.target.value })} maxLength={2000} />
              </Field>
            </div>
            <Field label="Genres (comma-separated)">
              <input className={inputCls} value={editSeries.genres.join(', ')} onChange={(e) => setEditSeries({ ...editSeries, genres: e.target.value.split(',').map((g) => g.trim()).filter(Boolean) })} />
            </Field>
            <Field label="Content rating">
              <select className={inputCls} value={editSeries.contentRating} onChange={(e) => setEditSeries({ ...editSeries, contentRating: e.target.value })}>
                {['TV-Y7', 'TV-G', 'TV-PG', 'TV-14', 'TV-MA'].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            <Field label="Status">
              <select className={inputCls} value={editSeries.status} onChange={(e) => setEditSeries({ ...editSeries, status: e.target.value as ContentStatus })}>
                <option value="placeholder">In development</option>
                <option value="demo">Demo footage</option>
                <option value="published">Published</option>
              </select>
            </Field>
            <Field label="Full-season price (credits)">
              <input type="number" min={0} className={inputCls} value={editSeries.seasonPriceCredits} onChange={(e) => setEditSeries({ ...editSeries, seasonPriceCredits: Number(e.target.value) })} />
            </Field>
            <Field label="Cover motif">
              <select className={inputCls} value={editSeries.art.motif} onChange={(e) => setEditSeries({ ...editSeries, art: { ...editSeries.art, motif: e.target.value as Series['art']['motif'] } })}>
                {MOTIFS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label="Glow colour">
              <input type="color" className="h-10 w-full rounded-xl bg-transparent" value={editSeries.art.glow} onChange={(e) => setEditSeries({ ...editSeries, art: { ...editSeries.art, glow: e.target.value } })} />
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editSeries.provisional} onChange={(e) => setEditSeries({ ...editSeries, provisional: e.target.checked })} className="accent-amber" />
              Provisional (not founder-approved)
            </label>
            <div className="flex justify-end sm:col-span-2">
              <Button type="submit">Save series</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!editEp} onClose={() => setEditEp(null)} title={editEp ? `Episode ${editEp.number}` : ''} wide>
        {editEp && (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (editEp.status === 'published' && !editEp.videoAssetId && !editEp.videoUrl) return toast('A published episode needs footage.', 'err');
              void saveEp(editEp);
            }}
          >
            <Field label="Title">
              <input className={inputCls} value={editEp.title} onChange={(e) => setEditEp({ ...editEp, title: e.target.value })} required maxLength={100} />
            </Field>
            <Field label="Number">
              <input type="number" min={1} className={inputCls} value={editEp.number} onChange={(e) => setEditEp({ ...editEp, number: Number(e.target.value) })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Logline">
                <textarea className={inputCls} rows={2} value={editEp.logline} onChange={(e) => setEditEp({ ...editEp, logline: e.target.value })} maxLength={400} />
              </Field>
            </div>
            <Field label="Status">
              <select className={inputCls} value={editEp.status} onChange={(e) => setEditEp({ ...editEp, status: e.target.value as ContentStatus })}>
                <option value="placeholder">In development (not watchable)</option>
                <option value="demo">Demo footage</option>
                <option value="published">Published</option>
              </select>
            </Field>
            <Field label="Pipeline stage">
              <select className={inputCls} value={editEp.stage} onChange={(e) => setEditEp({ ...editEp, stage: e.target.value as PipelineStage })}>
                {PIPELINE_STAGES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field label="Access">
              <select className={inputCls} value={editEp.access} onChange={(e) => setEditEp({ ...editEp, access: e.target.value as AccessTier })}>
                <option value="free">Free</option>
                <option value="premium">Premium</option>
              </select>
            </Field>
            <Field label="Unlock price (credits)">
              <input type="number" min={0} className={inputCls} value={editEp.priceCredits} onChange={(e) => setEditEp({ ...editEp, priceCredits: Number(e.target.value) })} />
            </Field>
            <Field label="Duration (seconds)">
              <input type="number" min={1} max={600} className={inputCls} value={editEp.durationSec} onChange={(e) => setEditEp({ ...editEp, durationSec: Number(e.target.value) })} />
            </Field>
            <Field label="Scheduled publication">
              <input type="date" className={inputCls} value={editEp.publishAt ?? ''} onChange={(e) => setEditEp({ ...editEp, publishAt: e.target.value || null })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="Remote video URL (HTTPS, optional)" hint="For CDN-hosted footage. Leave blank to use an imported file.">
                <input className={inputCls} type="url" pattern="https://.*" value={editEp.videoUrl?.startsWith('demo://') ? '' : editEp.videoUrl ?? ''} onChange={(e) => setEditEp({ ...editEp, videoUrl: e.target.value || null })} />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={editEp.provisional} onChange={(e) => setEditEp({ ...editEp, provisional: e.target.checked })} className="accent-amber" />
              Provisional title / story
            </label>
            <div className="flex justify-between sm:col-span-2">
              <Button
                type="button"
                variant="danger"
                onClick={async () => {
                  try {
                    await api.deleteEpisode(editEp.id);
                    setEditEp(null);
                    toast('Episode deleted');
                    await load();
                  } catch (x) {
                    toast(errMsg(x), 'err');
                  }
                }}
              >
                Delete
              </Button>
              <Button type="submit">Save episode</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

