import { useEffect, useState } from 'react';
import type { AssetRights, Character } from '../../../shared/types';
import { uid } from '../../lib/api';
import { useApp } from '../../lib/store';
import { getAssetUrl, putAsset, validateUpload } from '../../lib/mediaStore';
import { Button, Field, Icon, Modal, Pill, inputCls } from '../../components/ui';
import { useResource } from './useResource';

function RefImage({ id }: { id: string }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    void getAssetUrl(id).then(setSrc);
  }, [id]);
  return src ? <img src={src} alt="Reference" className="h-20 w-14 rounded-lg object-cover" /> : <div className="h-20 w-14 rounded-lg bg-white/5" />;
}

export default function Casting() {
  const { series, toast } = useApp();
  const chars = useResource('characters');
  const [edit, setEdit] = useState<Character | null>(null);

  const blank = (): Character => ({
    id: uid('chr'),
    seriesId: series[0]?.id ?? '',
    name: '',
    description: '',
    personality: '',
    biography: '',
    wardrobe: '',
    voiceProfile: '',
    continuity: '',
    generationPrompt: '',
    referenceImageAssetIds: [],
    rights: { source: 'unknown', license: '', commercialUseCleared: false, provenanceNotes: '', likenessConsent: 'not-applicable' },
    provisional: true,
  });

  async function addRef(file?: File) {
    if (!file || !edit) return;
    const err = validateUpload(file, 'image');
    if (err) return toast(err, 'err');
    const id = uid('img');
    await putAsset(id, file);
    setEdit({ ...edit, referenceImageAssetIds: [...edit.referenceImageAssetIds, id] });
  }

  const set = <K extends keyof Character>(k: K, v: Character[K]) => edit && setEdit({ ...edit, [k]: v });
  const setRights = <K extends keyof AssetRights>(k: K, v: AssetRights[K]) => edit && setEdit({ ...edit, rights: { ...edit.rights, [k]: v } });

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-display text-2xl">Digital casting</h2>
          <p className="text-sm text-mute">Reusable character records with continuity locks, generation prompts and rights provenance.</p>
        </div>
        <Button onClick={() => setEdit(blank())}>
          <Icon name="plus" className="h-4 w-4" /> Character
        </Button>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        {chars.items.map((c) => (
          <button key={c.id} onClick={() => setEdit(structuredClone(c))} className="rounded-2xl border border-line bg-panel/40 p-4 text-left hover:border-amber/40">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-lg">{c.name}</p>
                <p className="text-xs text-mute">{series.find((s) => s.id === c.seriesId)?.title}</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                {c.rights.commercialUseCleared ? <Pill tone="amber">Rights cleared</Pill> : <Pill tone="warn">Rights pending</Pill>}
                {c.provisional && <Pill>Provisional</Pill>}
              </div>
            </div>
            <p className="mt-2 text-sm text-ink/90">{c.description}</p>
            <p className="mt-1 text-xs text-mute">Wardrobe: {c.wardrobe || '—'}</p>
            <p className="mt-1 text-xs text-mute">{c.referenceImageAssetIds.length} reference image(s)</p>
          </button>
        ))}
      </div>

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.name || 'New character'} wide>
        {edit && (
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!edit.name.trim()) return toast('Name is required', 'err');
              if (await chars.save(edit)) setEdit(null);
            }}
          >
            <Field label="Name">
              <input className={inputCls} value={edit.name} onChange={(e) => set('name', e.target.value)} required />
            </Field>
            <Field label="Series">
              <select className={inputCls} value={edit.seriesId} onChange={(e) => set('seriesId', e.target.value)}>
                {series.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </Field>
            {(
              [
                ['description', 'Description'],
                ['personality', 'Personality'],
                ['biography', 'Biography'],
                ['wardrobe', 'Wardrobe'],
                ['voiceProfile', 'Voice profile'],
                ['continuity', 'Visual continuity requirements'],
              ] as const
            ).map(([k, label]) => (
              <Field key={k} label={label}>
                <textarea className={inputCls} rows={2} value={edit[k]} onChange={(e) => set(k, e.target.value)} />
              </Field>
            ))}
            <div className="sm:col-span-2">
              <Field label="AI generation prompt">
                <textarea className={inputCls} rows={4} value={edit.generationPrompt} onChange={(e) => set('generationPrompt', e.target.value)} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <p className="mb-1 text-sm text-mute">Reference images</p>
              <div className="flex flex-wrap items-center gap-2">
                {edit.referenceImageAssetIds.map((id) => (
                  <RefImage key={id} id={id} />
                ))}
                <label className="flex h-20 w-14 cursor-pointer items-center justify-center rounded-lg border border-dashed border-line text-mute hover:text-gold">
                  <Icon name="upload" />
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => addRef(e.target.files?.[0])} aria-label="Add reference image" />
                </label>
              </div>
            </div>
            <fieldset className="rounded-2xl border border-line p-3 sm:col-span-2">
              <legend className="px-1 text-sm text-gold">Commercial usage rights & provenance</legend>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Source">
                  <select className={inputCls} value={edit.rights.source} onChange={(e) => setRights('source', e.target.value as AssetRights['source'])}>
                    <option value="ai-generated">AI-generated</option>
                    <option value="licensed">Licensed</option>
                    <option value="original-capture">Original capture</option>
                    <option value="unknown">Unknown</option>
                  </select>
                </Field>
                <Field label="Provider / tool">
                  <input className={inputCls} value={edit.rights.provider ?? ''} onChange={(e) => setRights('provider', e.target.value)} />
                </Field>
                <Field label="License / terms">
                  <input className={inputCls} value={edit.rights.license} onChange={(e) => setRights('license', e.target.value)} />
                </Field>
                <Field label="Likeness consent">
                  <select className={inputCls} value={edit.rights.likenessConsent} onChange={(e) => setRights('likenessConsent', e.target.value as AssetRights['likenessConsent'])}>
                    <option value="not-applicable">Not applicable (synthetic)</option>
                    <option value="on-file">Consent on file</option>
                    <option value="missing">Missing</option>
                  </select>
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Provenance notes (model, prompt, seed, date, terms)">
                    <textarea className={inputCls} rows={2} value={edit.rights.provenanceNotes} onChange={(e) => setRights('provenanceNotes', e.target.value)} />
                  </Field>
                </div>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="accent-amber" checked={edit.rights.commercialUseCleared} onChange={(e) => setRights('commercialUseCleared', e.target.checked)} />
                  Cleared for commercial use
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" className="accent-amber" checked={edit.provisional} onChange={(e) => set('provisional', e.target.checked)} />
                  Provisional
                </label>
              </div>
            </fieldset>
            <div className="flex justify-between sm:col-span-2">
              {chars.items.some((c) => c.id === edit.id) ? (
                <Button type="button" variant="danger" onClick={async () => { await chars.remove(edit.id); setEdit(null); }}>
                  Delete
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={() => { void navigator.clipboard?.writeText(edit.generationPrompt); toast('Prompt copied'); }}>
                  Copy prompt
                </Button>
                <Button type="submit">Save character</Button>
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
