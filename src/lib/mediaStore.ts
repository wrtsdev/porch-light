// IndexedDB blob store for videos, thumbnails and reference images imported in
// demo mode. In production these go to object storage / a video CDN instead.

const DB = 'porchlight-media';
const STORE = 'assets';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const memory = new Map<string, Blob>(); // fallback when IndexedDB is blocked
const urls = new Map<string, string>();

export async function putAsset(id: string, blob: Blob) {
  memory.set(id, blob);
  try {
    const db = await open();
    await new Promise<void>((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(blob, id);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  } catch {
    /* in-memory only for this session */
  }
}

export async function getAssetUrl(id: string): Promise<string | undefined> {
  if (urls.has(id)) return urls.get(id);
  let blob = memory.get(id);
  if (!blob) {
    try {
      const db = await open();
      blob = await new Promise<Blob | undefined>((res, rej) => {
        const r = db.transaction(STORE).objectStore(STORE).get(id);
        r.onsuccess = () => res(r.result as Blob | undefined);
        r.onerror = () => rej(r.error);
      });
    } catch {
      blob = undefined;
    }
  }
  if (!blob) return undefined;
  const url = URL.createObjectURL(blob);
  urls.set(id, url);
  return url;
}

export async function clearAssets() {
  memory.clear();
  urls.forEach((u) => URL.revokeObjectURL(u));
  urls.clear();
  try {
    const db = await open();
    db.transaction(STORE, 'readwrite').objectStore(STORE).clear();
  } catch {
    /* ignore */
  }
}

/** Safe media upload validation (client side; the server repeats it). */
export const ALLOWED_VIDEO = ['video/mp4', 'video/webm', 'video/quicktime'];
export const ALLOWED_IMAGE = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export function validateUpload(file: File, kind: 'video' | 'image'): string | null {
  const allowed = kind === 'video' ? ALLOWED_VIDEO : ALLOWED_IMAGE;
  const max = kind === 'video' ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (!allowed.includes(file.type)) return `Unsupported ${kind} type: ${file.type || 'unknown'}`;
  if (file.size > max) return `${kind === 'video' ? 'Video' : 'Image'} exceeds ${Math.round(max / 1024 / 1024)} MB`;
  if (/[<>:"\\|?*]/.test(file.name)) return 'File name contains unsupported characters';
  return null;
}
