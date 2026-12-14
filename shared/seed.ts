// Seed catalog for Build 001, aligned with the Porch Light Studios Starter Kit
// v0.1 (docs/starter-kit/). Source of truth: PRODUCTION.md.
//
// Canon from the kit: series premise, Episode 1 "The Last Normal Night" script
// and shot list, characters Mara Kline, Dottie, Eli and June, environment and
// threat rules, 40 planned episodes of 45–90 s, 3 free episodes, 20-credit
// demo unlocks.
// Provisional (per the kit): Episode 2–5 titles, Ep 1 wardrobe and cliffhanger
// specifics, pricing and free-episode count. Episodes 6–40 have no titles yet.
// No production footage exists. Episodes 1–5 carry a generated DEMONSTRATION
// clip so playback, progress and paywall flows can be tested.

import type {
  Campaign,
  Character,
  Episode,
  GenerationPrompt,
  ProductionExpense,
  ProductionTask,
  PromoCode,
  Series,
  AssetRights,
} from './types.js';
import { DEFAULT_MONETIZATION, defaultAccessFor } from './monetization.js';

const NOW = '2026-12-13T12:00:00.000Z';

export const CTL_ID = 'ser-chasing-the-light';

export const SEED_SERIES: Series[] = [
  {
    id: CTL_ID,
    slug: 'chasing-the-light',
    title: 'Chasing the Light',
    tagline: 'When the streetlights begin to die, the darkness is not empty.',
    synopsis:
      'When the streetlights begin to die, a former emergency dispatcher discovers that the darkness is not empty. A group of misfits must stay within sunlight or artificial light to survive a mysterious entity that inhabits the dark — and as the darkness expands, their chances of survival diminish.',
    genres: ['Thriller', 'Supernatural', 'Suspense'],
    contentRating: 'TV-14',
    status: 'demo',
    featured: true,
    archived: false,
    art: { from: '#0b1020', to: '#1b2333', glow: '#f5b544', motif: 'beam' },
    trailerEpisodeId: 'ep-ctl-1-1',
    seasonPriceCredits: 400,
    provisional: false,
    createdAt: NOW,
    trendingScore: 98,
    releasedAt: '2026-12-01',
  },
];

/** Episode labels from the Starter Kit. 2–5 are provisional development titles. */
const KIT_EPISODES: [string, string][] = [
  ['The Last Normal Night', 'Mara watches streetlights die one by one. Dottie calls from the bodega.'],
  ['Get Inside', 'A temporary refuge becomes a trap when the street goes silent.'],
  ['The First Rule', 'June tests what happens at the edge of a beam of light.'],
  ['The Voice Outside', 'Eli hears a familiar voice from the darkness.'],
  ['Power Failure', 'The survivors realize their light supply is finite.'],
];

export const SEED_EPISODES: Episode[] = Array.from({ length: 40 }, (_, i): Episode => {
  const n = i + 1;
  const kit = KIT_EPISODES[i];
  const hasDemo = n <= 5;
  return {
    id: `ep-ctl-1-${n}`,
    seriesId: CTL_ID,
    season: 1,
    number: n,
    title: kit?.[0] ?? `Episode ${String(n).padStart(2, '0')}`,
    logline: kit?.[1] ?? 'Story and production pending.',
    durationSec: n === 1 ? 65 : 60,
    status: hasDemo ? 'demo' : 'placeholder',
    stage: n === 1 ? 'storyboard' : 'concept',
    access: defaultAccessFor(n),
    priceCredits: DEFAULT_MONETIZATION.defaultEpisodeCredits,
    videoUrl: hasDemo ? 'demo://chasing-the-light' : null,
    captionsVtt: hasDemo ? demoCaptions(n) : null,
    publishAt: null,
    provisional: n !== 1,
  };
});

function demoCaptions(n: number) {
  // Ep 1 lines come from the approved shot list; others are clearly marked demo.
  const lines =
    n === 1
      ? ['[Heavy rain. An electric click.]', 'MARA: Come on.', 'MARA: That’s not right.']
      : ['[DEMONSTRATION FOOTAGE — not episode content]', `[Episode ${n} has not been produced]`, '[Rain. Distant transformer hum.]'];
  return `WEBVTT

00:00.000 --> 00:03.200
${lines[0]}

00:03.200 --> 00:06.500
${lines[1]}

00:06.500 --> 00:10.000
${lines[2]}
`;
}

const PENDING_RIGHTS: AssetRights = {
  source: 'ai-generated',
  provider: 'TBD (OpenArt pipeline planned)',
  license: 'Pending — reference images not yet generated',
  commercialUseCleared: false,
  provenanceNotes: 'Lock identity, hair, wardrobe and voice before shooting. Record model, prompt, seed and terms for every reference image.',
  likenessConsent: 'not-applicable',
};

type Seed = Pick<Character, 'name' | 'description' | 'personality' | 'wardrobe' | 'continuity' | 'biography'> & { provisional: boolean };

const KIT_CHARACTERS: Seed[] = [
  {
    name: 'Mara Kline',
    description: 'Former 911 dispatcher who sees a city blackout behave impossibly.',
    personality: 'Observant, controlled under pressure.',
    biography: 'Lead. Reacts with confusion rather than melodrama (Ep 1, shot 04).',
    wardrobe: 'Pilot proposal (for review): charcoal raincoat, dark trousers, phone in hand.',
    continuity: 'Lock identity, hair, wardrobe and voice before shooting. Keep screen direction consistent when she crosses to the bodega.',
    provisional: false,
  },
  {
    name: 'Dottie',
    description: 'Grocery / bodega owner with a Boston accent who carries a bat.',
    personality: 'Protective and pragmatic.',
    biography: 'Pulls Mara inside in Ep 1. Keep her near the warm doorway.',
    wardrobe: 'Pilot proposal (for review): shop apron over a dark sweater; bat held low.',
    continuity: 'Warm doorway light source; bat always present.',
    provisional: false,
  },
  {
    name: 'Eli',
    description: 'Nervous young scavenger with a backpack.',
    personality: 'Nervous, resourceful.',
    biography: 'Appears in the bodega in later scenes.',
    wardrobe: 'Backpack (details TBD).',
    continuity: 'Backpack design locked once generated.',
    provisional: false,
  },
  {
    name: 'June',
    description: 'Black scientist with braids and a brass lantern.',
    personality: 'Analytical, calm.',
    biography: 'Introduced after the opening episode. Tests the edges of light.',
    wardrobe: 'Brass lantern (signature prop); outfit TBD.',
    continuity: 'Preserve lantern design throughout the series.',
    provisional: false,
  },
];

export const SEED_CHARACTERS: Character[] = KIT_CHARACTERS.map((c, i) => ({
  id: `chr-ctl-${i + 1}`,
  seriesId: CTL_ID,
  ...c,
  voiceProfile: 'TBD — original or synthetic voice with commercial rights. Do not clone anyone without authorization.',
  generationPrompt: `Photorealistic original cinematic supernatural thriller, vertical 9:16. ${c.name}: ${c.description} ${c.wardrobe.replace(/^Pilot proposal \(for review\): /, '')} Grounded urban realism, cool blue-gray rain-soaked street with practical warm amber light, subtle film grain, natural performance. No text, no logos, no watermarks.`,
  referenceImageAssetIds: [],
  rights: PENDING_RIGHTS,
}));

export const SERIES_BIBLE = {
  environment:
    'Rain-soaked Boston-inspired neighborhood street, one amber streetlight, warm bodega doorway, wet blue-gray pavement, dark shopfronts. No real business branding.',
  threat:
    'Environmental absence, pressure, reflections and rain disappearing. No humanoid, tentacles, eyes or visible creature. No gore. Keep geography and the direction of advancing darkness consistent.',
  lightRules: 'Stable light compresses the darkness; sunlight stalls it; reflected light disrupts it. Artificial light is finite.',
  sound: 'Rain, distant transformer hum, abrupt gaps in sound, restrained low-frequency tension. Original or licensed sound only.',
};

const OPENART_TEMPLATE =
  'Photorealistic original cinematic supernatural thriller, vertical 9:16, grounded urban realism, cool blue-gray rain-soaked street contrasting with practical warm amber light, subtle film grain, natural human performance, restrained camera movement, realistic rain and wet reflections. Preserve supplied character identity, clothing, proportions, environment geography and light sources. The supernatural darkness is a physically impossible absence of detail and rainfall, not a visible monster. No visible creature, no gore, no titles, no subtitles, no logos, no watermarks. [Insert shot-specific action from table, camera framing, and intended duration.] Avoid face changes, additional people, jump cuts, artificial lighting changes unrelated to action.';

/** Episode 1 shot list (65 s) from PRODUCTION.md. */
export const EP1_SHOTS: { time: string; shot: string; action: string; audio: string }[] = [
  { time: '00–07', shot: '01 Wide vertical', action: 'Wet street at night. A far streetlight clicks off. A second one follows. The amber light nearest camera remains.', audio: 'Heavy rain, abrupt electric click.' },
  { time: '07–15', shot: '02 Medium', action: 'Mara stops beneath the nearest streetlight, looks down the block. She tries her phone. Screen displays no signal (add in edit).', audio: 'Mara: “Come on.”' },
  { time: '15–23', shot: '03 Insert', action: 'Puddle and curb. Rain ripples stop at a clean, irregular boundary as if the drops vanish. The reflection of the far light disappears.', audio: 'Rain subtly cuts out on the dark side.' },
  { time: '23–31', shot: '04 Close-up', action: 'Mara watches the boundary move. Her face registers confusion rather than melodrama.', audio: 'Mara: “That’s not right.”' },
  { time: '31–39', shot: '05 Reverse', action: 'Warm bodega entrance. Dottie appears holding the door, gesturing urgently, bat held low.', audio: 'Dottie: “Get inside!”' },
  { time: '39–49', shot: '06 Tracking', action: 'Mara heads for the shop. The streetlight behind her flickers. Hold screen direction consistent with previous shot.', audio: 'Footsteps, flickering hum.' },
  { time: '49–58', shot: '07 Doorway', action: 'Dottie pulls Mara in. Door closes. Through the glass, the streetlight dies; the darkness stops at the warm pool of light outside.', audio: 'Door chime, sudden silence.' },
  { time: '58–65', shot: '08 Cliffhanger', action: 'Inside, the overhead fluorescent tube flickers once. Mara and Dottie look up. Hard cut to black before it goes out.', audio: 'Dottie, quietly: “Not this one too.” End sting. (For review)' },
];

/** Video prompt pack (added 2026-12-13): stills in ChatGPT, motion in an image-to-video model. */
export const VIDEO_PROMPT_PACK: GenerationPrompt[] = [
  {
    id: 'prm-pack-chatgpt-stills',
    seriesId: CTL_ID,
    title: 'ChatGPT: character sheets + Ep 01 keyframes',
    kind: 'character',
    provider: 'chatgpt-images',
    tags: ['pack', 'ep01', 'keyframes', 'chatgpt'],
    updatedAt: NOW,
    body: `You're the visual development artist for "Chasing the Light," an original supernatural thriller made as vertical microdrama episodes. Generate images ONE AT A TIME, in vertical 9:16, photorealistic, cinematic. Wait for my "next" after each.

LOOK (apply to every image): grounded urban realism; a rain-soaked Boston-inspired neighborhood street at night; cool blue-gray wet pavement and reflections against warm practical amber light (one streetlight, a bodega doorway); subtle film grain; natural performances; no text, no logos, no real business names, no watermarks.

THREAT RULE: the darkness is an impossible ABSENCE: rain and reflections simply vanish at its edge. Never a creature, eyes, tentacles, silhouette or gore.

CHARACTERS (keep identical in every image once approved):
- MARA KLINE: former 911 dispatcher; observant, controlled. Charcoal raincoat, dark trousers, phone in hand.
- DOTTIE: bodega owner, tough and protective; shop apron over a dark sweater; holds a baseball bat low.

STEP 1: Character sheet for Mara: front, 3/4 and profile, neutral expression, plain dark backdrop, same outfit.
STEP 2: Same for Dottie.
STEP 3: After I approve both, make one keyframe (the first frame) for each shot of Episode 1, "The Last Normal Night":
01 Wide: empty wet street at night; a far streetlight just went dark; the nearest amber light still on.
02 Medium: Mara stops beneath the nearest streetlight, looking down the block, phone in hand.
03 Insert: puddle at the curb; ripples stop at a clean, irregular edge where the rain vanishes.
04 Close-up: Mara's face, confused, not panicked, lit by amber.
05 Reverse: warm bodega doorway; Dottie holding the door, gesturing urgently, bat low.
06 Tracking: Mara hurrying toward the shop; the streetlight behind her flickering. Keep her moving left to right.
07 Doorway: inside looking out through the glass: the streetlight dead, darkness stopped at the warm pool of light.
08 Interior: Mara and Dottie inside the bodega looking up at a flickering fluorescent tube.

Keep the same faces, wardrobe, street layout and light direction across all shots.`,
  },
  {
    id: 'prm-pack-i2v-template',
    seriesId: CTL_ID,
    title: 'Image-to-video shot template (attach keyframe)',
    kind: 'shot',
    provider: 'openart',
    tags: ['pack', 'ep01', 'image-to-video', 'template'],
    updatedAt: NOW,
    body: `Animate the supplied image as one continuous vertical 9:16 shot, [5 or 10] seconds, photorealistic and cinematic. Preserve the character's face, hair, clothing and proportions exactly, plus the street geography and light sources. Restrained camera: [CAMERA]. Action: [ACTION]. Realistic rain and wet reflections; electrical flicker only where described. The darkness is an absence where rain and reflections vanish, never a visible creature. No cuts, no extra people, no text, no subtitles, no logos, no watermark.

Ep 01 fill-ins:
1. Locked camera. Far streetlight clicks off, then the next; the nearest stays lit.
2. Slow push-in. Mara stops, looks down the block, lifts her phone.
3. Locked macro. The dry edge of the puddle creeps slowly toward the camera.
4. Slight drift. Mara watches the edge move; her brow tightens.
5. Locked. Dottie swings the door wider and waves Mara in.
6. Tracking left to right. Mara walks fast; the light behind her flickers.
7. Locked, through the glass. The streetlight dies; the darkness halts at the warm light.
8. Slow tilt up. The fluorescent tube flickers once. End on that frame.

Run shot 1 once as the proof-of-style test before generating the rest (needs founder approval to spend credits).`,
  },
  {
    id: 'prm-pack-delivery-spec',
    seriesId: CTL_ID,
    title: 'Episode master delivery spec (for Bunny Stream)',
    kind: 'script',
    provider: 'any-video',
    tags: ['pack', 'delivery', 'spec'],
    updatedAt: NOW,
    body: `Finished episode file (upload in StudioOS → Content → Attach video):
- 1080×1920 (9:16), MP4, H.264 video + AAC 48 kHz stereo
- 24 fps constant, about 10 Mbps (Bunny re-encodes for adaptive streaming)
- Mixed for phones at about −14 LUFS
- Captions as a separate .vtt file (Content → Captions)
- Name: CTL_S01E01_master_v1.mp4
- QC before upload: identity, light direction, rain continuity, audio licensing, flicker warning if needed.`,
  },
];

export const SEED_PROMPTS: GenerationPrompt[] = [
  ...VIDEO_PROMPT_PACK,
  { id: 'prm-openart-template', seriesId: CTL_ID, title: 'OpenArt master template', kind: 'shot', provider: 'openart', tags: ['template', 'canon'], updatedAt: NOW, body: OPENART_TEMPLATE },
  {
    id: 'prm-proof-of-style',
    seriesId: CTL_ID,
    title: 'First generation — proof-of-style shot',
    kind: 'shot',
    provider: 'any-video',
    tags: ['test', 'needs-authorization'],
    updatedAt: NOW,
    body:
      'Vertical 9:16, cinematic photorealistic supernatural thriller. Locked camera facing along an empty rain-soaked neighborhood street at night, from beneath a single warm amber streetlamp. Cool slate-blue pavement and reflections. A distant lamp goes out, then another, with a small gap between the two. The near lamp stays lit. At the boundary of the darkness, rain and reflected light simply vanish, creating a subtle impossible absence. No actors, no visible monster, no text, no logos. Natural rain and realistic electrical flicker. One continuous restrained shot, no camera cuts. Target 5 seconds if supported. Generate one test before committing to the pilot. Check model price and aspect-ratio support first.',
  },
  ...EP1_SHOTS.map((s, i): GenerationPrompt => ({
    id: `prm-ep1-shot-${i + 1}`,
    seriesId: CTL_ID,
    title: `Ep 01 · Shot ${s.shot} (${s.time}s)`,
    kind: 'shot',
    provider: 'openart',
    tags: ['ep01', 'shot-list'],
    updatedAt: NOW,
    body: OPENART_TEMPLATE.replace('[Insert shot-specific action from table, camera framing, and intended duration.]', `Shot ${s.shot}, ${s.time} seconds: ${s.action} Sound reference: ${s.audio}`),
  })),
];

export const SEED_TASKS: ProductionTask[] = [
  { id: 'tsk-1', seriesId: CTL_ID, episodeId: 'ep-ctl-1-1', title: 'Approve Ep 1 wardrobe and cliffhanger (adaptation choices)', stage: 'review', assignee: 'Founder', dueDate: '2026-12-18', notes: 'Marked “for review” in PRODUCTION.md' },
  { id: 'tsk-2', seriesId: CTL_ID, episodeId: null, title: 'Render and approve reference images: Mara, Dottie', stage: 'storyboard', assignee: 'AI Producer', dueDate: '2026-12-22', notes: 'Required before any character shots' },
  { id: 'tsk-3', seriesId: CTL_ID, episodeId: 'ep-ctl-1-1', title: 'Generate one proof-of-style test shot', stage: 'generation', assignee: 'AI Producer', dueDate: '2026-12-23', notes: 'Needs founder authorization — spends generation credits. Check price & 9:16 support first.' },
  { id: 'tsk-4', seriesId: CTL_ID, episodeId: 'ep-ctl-1-1', title: 'Generate Ep 1 shots 01–08', stage: 'concept', assignee: 'AI Producer', dueDate: null, notes: 'After style test passes' },
  { id: 'tsk-5', seriesId: CTL_ID, episodeId: 'ep-ctl-1-1', title: 'Edit 65 s episode, captions, audio; export 1080×1920 H.264+AAC', stage: 'concept', assignee: 'Editor', dueDate: null, notes: 'Clean master + captioned social cut' },
  { id: 'tsk-6', seriesId: CTL_ID, episodeId: 'ep-ctl-1-1', title: 'QC: identity, light direction, rain continuity, audio licensing, flicker warning', stage: 'concept', assignee: 'QA', dueDate: null, notes: '' },
  { id: 'tsk-7', seriesId: CTL_ID, episodeId: null, title: 'Start rights / provenance log', stage: 'script', assignee: 'Founder', dueDate: '2026-12-20', notes: 'Model, prompt, seed, terms per asset' },
  { id: 'tsk-8', seriesId: CTL_ID, episodeId: 'ep-ctl-1-2', title: 'Confirm titles for Ep 2–5', stage: 'concept', assignee: 'Showrunner', dueDate: null, notes: 'Currently provisional' },
];

export const SEED_EXPENSES: ProductionExpense[] = [
  { id: 'exp-1', seriesId: CTL_ID, episodeId: 'ep-ctl-1-1', category: 'generation-credits', description: 'ILLUSTRATIVE: Ep 1 shot generation estimate', amountUsd: 40, credits: 800, date: '2026-12-23', sample: true },
  { id: 'exp-2', seriesId: CTL_ID, episodeId: 'ep-ctl-1-1', category: 'regeneration', description: 'ILLUSTRATIVE: Ep 1 re-renders estimate', amountUsd: 12, credits: 240, date: '2026-12-24', sample: true },
  { id: 'exp-3', seriesId: CTL_ID, episodeId: 'ep-ctl-1-1', category: 'voice', description: 'ILLUSTRATIVE: Ep 1 voice lines estimate', amountUsd: 8, date: '2026-12-24', sample: true },
  { id: 'exp-4', seriesId: CTL_ID, episodeId: 'ep-ctl-1-1', category: 'editing-hours', description: 'ILLUSTRATIVE: Ep 1 edit estimate', amountUsd: 120, hours: 6, date: '2026-12-26', sample: true },
  { id: 'exp-5', seriesId: CTL_ID, episodeId: null, category: 'marketing', description: 'ILLUSTRATIVE: pilot teaser boost estimate', amountUsd: 150, date: '2027-01-05', sample: true },
];

export const SEED_CAMPAIGNS: Campaign[] = [
  { id: 'cmp-1', name: 'Pilot teaser — streetlights', channel: 'TikTok', utmSource: 'tiktok', utmMedium: 'social', utmCampaign: 'ctl_pilot', landingSeriesId: CTL_ID, budgetUsd: 150, status: 'draft' },
  { id: 'cmp-2', name: 'Pilot cliffhanger cut', channel: 'Instagram Reels', utmSource: 'instagram', utmMedium: 'social', utmCampaign: 'ctl_cliffhanger', landingSeriesId: CTL_ID, budgetUsd: 100, status: 'draft' },
];

export const SEED_PROMOS: PromoCode[] = [
  { code: 'PORCHLIGHT', credits: 100, description: 'Demo promo: 100 test credits', active: true },
];
