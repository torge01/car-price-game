import { ALLOWED_UPLOAD_TYPES } from '../../src/lib/uploadTypes';

export type IntakeInput = { listingNo: string | null; html: string | null; photoUrls: string[] };
export type IntakeConfig = { siteUrl: string; token: string };
export type Progress =
  | { phase: 'photos' | 'uploading'; done: number; total: number }
  | { phase: 'creating' };
export type IntakeDeps = { fetch: typeof fetch; onProgress: (p: Progress) => void };
export type IntakeCode = 'auth' | 'settings' | 'photo' | 'nophotos' | 'sign' | 'upload' | 'create' | 'network';

export class IntakeError extends Error {
  constructor(public code: IntakeCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

export const MAX_PHOTOS = 20;
const ALLOWED = new Set<string>(ALLOWED_UPLOAD_TYPES);
const EXT_TYPES: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif',
};

export function isPhotoHost(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && u.hostname.endsWith('.shbdn.com');
  } catch {
    return false;
  }
}

function basename(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.split('/').pop() ?? '') || 'photo';
  } catch {
    return 'photo';
  }
}

function photoType(headerType: string | null, name: string): string | null {
  const h = (headerType ?? '').split(';')[0].trim().toLowerCase();
  if (h && h !== 'application/octet-stream') return h;
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TYPES[ext] ?? null;
}

async function api(f: typeof fetch, cfg: IntakeConfig, path: string, body: unknown, failCode: IntakeCode) {
  let res: Response;
  try {
    res = await f(`${cfg.siteUrl.replace(/\/+$/, '')}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: `Bearer ${cfg.token}` },
      body: JSON.stringify(body),
    });
  } catch (e) {
    throw new IntakeError('network', String(e));
  }
  if (res.status === 401) throw new IntakeError('auth');
  if (!res.ok) {
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new IntakeError(failCode, j?.error ?? String(res.status));
  }
  return res.json();
}

type Photo = { name: string; type: string; blob: Blob };

/** Mirrors storage-js uploadToSignedUrl for a Blob body: PUT multipart, x-upsert, cacheControl field. */
async function putSigned(f: typeof fetch, u: { token: string; signedUrl: string }, blob: Blob) {
  const url = new URL(u.signedUrl);
  url.searchParams.set('token', u.token);
  const body = new FormData();
  body.append('cacheControl', '3600');
  body.append('', blob);
  let res: Response;
  try {
    res = await f(url.toString(), { method: 'PUT', headers: { 'x-upsert': 'false' }, body });
  } catch (e) {
    throw new IntakeError('upload', String(e));
  }
  if (!res.ok) throw new IntakeError('upload', String(res.status));
}

export async function runIntake(
  input: IntakeInput,
  cfg: IntakeConfig,
  deps: IntakeDeps,
): Promise<{ reviewUrl: string; skipped: string[]; truncated: number }> {
  const { fetch: f, onProgress } = deps;
  const skipped: string[] = [];
  // Only https photo hosts under shbdn.com are ever fetched; others are skipped.
  const allowedUrls = input.photoUrls.filter((u) => {
    if (isPhotoHost(u)) return true;
    skipped.push(u);
    return false;
  });
  const urls = allowedUrls.slice(0, MAX_PHOTOS);
  const truncated = allowedUrls.length - urls.length;
  const photos: Photo[] = [];
  onProgress({ phase: 'photos', done: 0, total: urls.length });
  for (let i = 0; i < urls.length; i++) {
    let res: Response;
    try {
      res = await f(urls[i]);
    } catch (e) {
      throw new IntakeError('photo', String(e));
    }
    if (!res.ok) throw new IntakeError('photo', `${res.status} ${urls[i]}`);
    const name = basename(urls[i]);
    const type = photoType(res.headers.get('content-type'), name);
    if (!type || !ALLOWED.has(type) || !type.startsWith('image/')) {
      skipped.push(urls[i]);
    } else {
      const buf = await res.arrayBuffer();
      photos.push({ name, type, blob: new Blob([buf], { type }) });
    }
    onProgress({ phase: 'photos', done: i + 1, total: urls.length });
  }
  if (photos.length === 0) throw new IntakeError('nophotos');

  const htmlBlob = input.html ? new Blob([input.html], { type: 'text/html' }) : null;
  const files = [
    ...(htmlBlob ? [{ name: 'listing.html', type: 'text/html' }] : []),
    ...photos.map((p) => ({ name: p.name, type: p.type })),
  ];
  const signed = (await api(f, cfg, '/api/admin/uploads/sign', { files }, 'sign')) as {
    uploads: { path: string; token: string; signedUrl: string }[];
  };
  if (!Array.isArray(signed.uploads) || signed.uploads.length !== files.length) throw new IntakeError('sign', 'mismatch');

  const blobs = [...(htmlBlob ? [htmlBlob] : []), ...photos.map((p) => p.blob)];
  onProgress({ phase: 'uploading', done: 0, total: blobs.length });
  for (let i = 0; i < blobs.length; i++) {
    await putSigned(f, signed.uploads[i], blobs[i]);
    onProgress({ phase: 'uploading', done: i + 1, total: blobs.length });
  }

  onProgress({ phase: 'creating' });
  const off = htmlBlob ? 1 : 0;
  const car = (await api(
    f, cfg, '/api/admin/cars',
    { htmlPath: htmlBlob ? signed.uploads[0].path : null, photoPaths: signed.uploads.slice(off).map((u) => u.path) },
    'create',
  )) as { reviewUrl?: string };
  if (!car.reviewUrl) throw new IntakeError('create', 'no reviewUrl');
  return { reviewUrl: car.reviewUrl, skipped, truncated };
}
