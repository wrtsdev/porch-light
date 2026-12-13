// Acceptance criteria exercised against the browser demo-mode API (used by the preview).
import { beforeEach, describe, expect, it } from 'vitest';
import { LocalApi, DEMO_PASSWORD } from '../src/lib/localApi';

let api: LocalApi;
beforeEach(async () => {
  api = new LocalApi();
  await api.resetDemo();
});

describe('demo-mode acceptance flows', () => {
  it('1. browse series and the 40-episode catalog', async () => {
    const s = await api.listSeries();
    expect(s.map((x) => x.title)).toEqual(['Chasing the Light']);
    const eps = await api.listEpisodes(s[0].id);
    expect(eps).toHaveLength(40);
    expect(eps.slice(0, 5).map((e) => e.title)).toEqual(['The Last Normal Night', 'Get Inside', 'The First Rule', 'The Voice Outside', 'Power Failure']);
    expect(eps.filter((e) => e.status === 'placeholder')).toHaveLength(35);
  });

  it('2–3. plays demo video; progress saves and resumes', async () => {
    await api.signIn('viewer@demo.porchlight', DEMO_PASSWORD);
    const p = await api.getPlayback('ep-ctl-1-1');
    expect(p.allowed).toBe(true);
    expect(p.src).toBeTruthy();
    await api.saveProgress({ episodeId: 'ep-ctl-1-1', seriesId: 'ser-chasing-the-light', positionSec: 6, durationSec: 10, completed: false });
    expect((await api.listProgress())[0].positionSec).toBe(6);
  });

  it('4. maintains a watchlist', async () => {
    await api.signIn('viewer@demo.porchlight', DEMO_PASSWORD);
    expect(await api.toggleWatchlist('ser-chasing-the-light')).toEqual(['ser-chasing-the-light']);
    expect(await api.toggleWatchlist('ser-chasing-the-light')).toEqual([]);
  });

  it('5. simulates premium access: locked → credits unlock → playable', async () => {
    expect((await api.getPlayback('ep-ctl-1-4')).allowed).toBe(false);
    await api.signIn('viewer@demo.porchlight', DEMO_PASSWORD);
    const u = await api.unlockEpisode('ep-ctl-1-4');
    expect(u.creditBalance).toBe(80);
    expect((await api.getPlayback('ep-ctl-1-4')).allowed).toBe(true);
    await expect(api.unlockEpisode('ep-ctl-1-8')).rejects.toThrow(/not been produced/);
    const sub = await api.subscribe('annual');
    expect(sub.subscription.status).toBe('active');
    expect((await api.listTransactions()).every((t) => t.simulated)).toBe(true);
  });

  it('6–8. admin manages series, attaches video, characters and tasks; viewers are refused', async () => {
    await api.signIn('viewer@demo.porchlight', DEMO_PASSWORD);
    await expect(api.list('tasks')).rejects.toThrow(/Not authorized/);
    await api.signIn('founder@demo.porchlight', DEMO_PASSWORD);
    const [s] = await api.listSeries();
    await api.saveSeries({ ...s, id: 'ser-new', slug: '', title: 'Another Story' });
    expect((await api.listSeries()).find((x) => x.id === 'ser-new')?.slug).toBe('another-story');
    const file = new File([new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70])], 'clip.mp4', { type: 'video/mp4' });
    const ep = await api.attachVideo('ep-ctl-1-6', file);
    expect(ep.status).toBe('demo');
    await expect(api.attachVideo('ep-ctl-1-6', new File(['x'], 'a.exe', { type: 'application/x-msdownload' }))).rejects.toThrow(/Unsupported/);
    const chars = await api.list('characters');
    expect(chars.map((c) => c.name)).toContain('June');
    await api.save('tasks', { id: 'tsk-x', seriesId: 'ser-chasing-the-light', episodeId: null, title: 'X', stage: 'review', assignee: '', dueDate: null, notes: '' });
    expect((await api.list('tasks')).some((t) => t.id === 'tsk-x')).toBe(true);
    expect((await api.listAudit()).length).toBeGreaterThan(2);
  });

  it('honours analytics opt-out', async () => {
    await api.signIn('viewer@demo.porchlight', DEMO_PASSWORD);
    await api.updateProfile({ privacy: { analytics: false, personalization: true, marketingEmail: false } });
    const before = (await api.listEvents()).length;
    api.track('episode_start', { number: 1 });
    await new Promise((r) => setTimeout(r, 10));
    expect((await api.listEvents()).length).toBe(before);
  });
});
