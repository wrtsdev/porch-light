// Minimal TUS 1.0.0 client for direct-to-Bunny uploads: create, then PATCH in
// chunks with progress; on a failed chunk it asks the server for the offset
// (HEAD) and resumes, up to 3 retries per chunk.

const CHUNK = 8 * 1024 * 1024;
const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));

export async function tusUpload(
  file: Blob,
  endpoint: string,
  auth: Record<string, string>,
  metadata: Record<string, string>,
  onProgress: (pct: number) => void,
) {
  const base = { 'Tus-Resumable': '1.0.0', ...auth };
  const create = await fetch(endpoint, {
    method: 'POST',
    headers: {
      ...base,
      'Upload-Length': String(file.size),
      'Upload-Metadata': Object.entries(metadata)
        .map(([k, v]) => `${k} ${b64(v)}`)
        .join(','),
    },
  });
  if (create.status !== 201) throw new Error(`Video service refused the upload (${create.status}).`);
  const loc = create.headers.get('Location');
  if (!loc) throw new Error('Video service did not return an upload location.');
  const url = new URL(loc, endpoint).toString();

  let offset = 0;
  onProgress(0);
  while (offset < file.size) {
    let attempt = 0;
    for (;;) {
      try {
        const chunk = file.slice(offset, Math.min(offset + CHUNK, file.size));
        const r = await fetch(url, {
          method: 'PATCH',
          headers: { ...base, 'Upload-Offset': String(offset), 'Content-Type': 'application/offset+octet-stream' },
          body: chunk,
        });
        if (r.status !== 204) throw new Error(`status ${r.status}`);
        offset = Number(r.headers.get('Upload-Offset') ?? offset + chunk.size);
        break;
      } catch (e) {
        if (++attempt > 3) throw new Error(`Upload failed: ${e instanceof Error ? e.message : 'network error'}`);
        await new Promise((res) => setTimeout(res, 1000 * attempt));
        const head = await fetch(url, { method: 'HEAD', headers: base }).catch(() => null);
        if (head?.ok) offset = Number(head.headers.get('Upload-Offset') ?? offset);
      }
    }
    onProgress(Math.round((offset / file.size) * 100));
  }
}
