// Event tracking + UTM attribution. Events are buffered and sent to the active
// API implementation; real behaviour replaces sample metrics once live.

const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'ref'] as const;

function safeStorage(): Storage | null {
  try {
    const s = window.sessionStorage;
    s.setItem('__t', '1');
    s.removeItem('__t');
    return s;
  } catch {
    return null;
  }
}

let memSession: string | null = null;
let memUtm: Record<string, string> = {};

export function sessionId(): string {
  const s = safeStorage();
  const existing = s?.getItem('pl_session') ?? memSession;
  if (existing) return existing;
  const id = `s-${Math.random().toString(36).slice(2, 12)}`;
  s?.setItem('pl_session', id);
  memSession = id;
  return id;
}

/** Capture UTM / referral parameters from the landing URL (search or hash). */
export function captureAttribution(href = typeof location !== 'undefined' ? location.href : ''): Record<string, string> {
  const s = safeStorage();
  const url = new URL(href || 'http://x/');
  const params = new URLSearchParams(url.search);
  const hashQuery = url.hash.includes('?') ? url.hash.slice(url.hash.indexOf('?') + 1) : '';
  new URLSearchParams(hashQuery).forEach((v, k) => params.set(k, v));
  const found: Record<string, string> = {};
  UTM_KEYS.forEach((k) => {
    const v = params.get(k);
    if (v) found[k] = v.slice(0, 120);
  });
  if (Object.keys(found).length) {
    memUtm = found;
    s?.setItem('pl_utm', JSON.stringify(found));
  }
  return currentAttribution();
}

export function currentAttribution(): Record<string, string> {
  const s = safeStorage();
  try {
    return JSON.parse(s?.getItem('pl_utm') ?? 'null') ?? memUtm;
  } catch {
    return memUtm;
  }
}

export function buildUtmUrl(base: string, utm: { source: string; medium: string; campaign: string; content?: string }) {
  const u = new URL(base);
  u.searchParams.set('utm_source', utm.source);
  u.searchParams.set('utm_medium', utm.medium);
  u.searchParams.set('utm_campaign', utm.campaign);
  if (utm.content) u.searchParams.set('utm_content', utm.content);
  return u.toString();
}
