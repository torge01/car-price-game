// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { runIntake, IntakeError, type Progress } from '../../extension/src/intake';

const cfg = { siteUrl: 'https://game.example/', token: 'tok' };
const input = {
  listingNo: '1',
  html: '<div id="classifiedDetail">x</div>',
  photoUrls: ['https://i0.shbdn.com/p/x16_1a.avif', 'https://i0.shbdn.com/p/x16_1b.jpg'],
};
const json = (b: unknown, status = 200) => Response.json(b, { status });

type Call = { url: string; init?: RequestInit };
function mk(over: Partial<Record<string, (c: Call) => Response>> = {}) {
  const calls: Call[] = [];
  const f = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    const c = { url: u, init };
    calls.push(c);
    if (u.startsWith('https://i0.shbdn.com/')) {
      if (over.photo) return over.photo(c);
      return new Response(new Uint8Array([1, 2, 3]), {
        headers: { 'content-type': u.endsWith('.avif') ? 'image/avif' : '' },
      });
    }
    if (u.endsWith('/api/admin/uploads/sign')) {
      if (over.sign) return over.sign(c);
      const files = JSON.parse(String(init?.body)).files as unknown[];
      return json({
        uploads: files.map((_, i) => ({ path: `d/${i}`, token: 't', signedUrl: `https://sb.example/storage/v1/object/upload/sign/uploads/d/${i}?token=t` })),
      });
    }
    if (u.startsWith('https://sb.example/')) return over.upload ? over.upload(c) : json({ Key: 'k' });
    if (u.endsWith('/api/admin/cars')) return over.cars ? over.cars(c) : json({ carId: 'c1', reviewUrl: 'https://game.example/admin/review/c1' });
    throw new Error('unexpected ' + u);
  });
  return { f: f as unknown as typeof fetch, calls };
}

describe('runIntake', () => {
  it('happy path: fetch photos, sign, upload, create draft', async () => {
    const { f, calls } = mk();
    const progress: Progress[] = [];
    const r = await runIntake(input, cfg, { fetch: f, onProgress: (p) => progress.push(p) });
    expect(r.reviewUrl).toBe('https://game.example/admin/review/c1');
    expect(progress.flatMap((p) => (p.phase === 'photos' ? [`${p.done}/${p.total}`] : []))).toEqual(['0/2', '1/2', '2/2']);
    const sign = calls.find((c) => c.url.endsWith('/uploads/sign'))!;
    expect((sign.init!.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(JSON.parse(String(sign.init!.body)).files).toEqual([
      { name: 'listing.html', type: 'text/html' },
      { name: 'x16_1a.avif', type: 'image/avif' },
      { name: 'x16_1b.jpg', type: 'image/jpeg' },
    ]);
    const ups = calls.filter((c) => c.url.startsWith('https://sb.example/'));
    expect(ups).toHaveLength(3);
    expect(ups[0].init!.method).toBe('PUT');
    expect((ups[0].init!.headers as Record<string, string>)['x-upsert']).toBe('false');
    expect(ups[0].init!.body).toBeInstanceOf(FormData);
    const car = calls.find((c) => c.url.endsWith('/api/admin/cars'))!;
    expect(JSON.parse(String(car.init!.body))).toEqual({ htmlPath: 'd/0', photoPaths: ['d/1', 'd/2'] });
  });

  it('401 from sign -> auth error', async () => {
    const { f } = mk({ sign: () => json({ error: 'unauthorized' }, 401) });
    await expect(runIntake(input, cfg, { fetch: f, onProgress() {} })).rejects.toMatchObject({ code: 'auth' });
  });

  it('failed photo fetch aborts before signing', async () => {
    const { f, calls } = mk({ photo: () => new Response('no', { status: 403 }) });
    await expect(runIntake(input, cfg, { fetch: f, onProgress() {} })).rejects.toMatchObject({ code: 'photo' });
    expect(calls.some((c) => c.url.includes('/uploads/sign'))).toBe(false);
  });

  it('sign error with a code -> sign error', async () => {
    const { f } = mk({ sign: () => json({ error: 'unsupported_type' }, 400) });
    const e = await runIntake(input, cfg, { fetch: f, onProgress() {} }).catch((x) => x);
    expect(e).toBeInstanceOf(IntakeError);
    expect(e.code).toBe('sign');
  });

  it('skips disallowed photo types and records them', async () => {
    const { f } = mk({ photo: () => new Response('x', { headers: { 'content-type': 'image/gif' } }) });
    const e = await runIntake({ ...input, photoUrls: ['https://i0.shbdn.com/p/a.gif'] }, cfg, { fetch: f, onProgress() {} }).catch((x) => x);
    expect(e.code).toBe('nophotos');
  });

  it('skips non-shbdn / non-https photo urls without fetching them', async () => {
    const { f, calls } = mk();
    const r = await runIntake(
      { ...input, photoUrls: [...input.photoUrls, 'http://i0.shbdn.com/p/x16_1c.avif', 'https://evil.example/x16_1d.avif'] },
      cfg, { fetch: f, onProgress() {} },
    );
    expect(r.skipped).toHaveLength(2);
    expect(calls.some((c) => c.url.includes('evil.example') || c.url.startsWith('http://'))).toBe(false);
  });

  it('reports truncation beyond 20 photos', async () => {
    const { f } = mk();
    const urls = Array.from({ length: 22 }, (_, i) => `https://i0.shbdn.com/p/x16_1${i}.avif`);
    const r = await runIntake({ ...input, photoUrls: urls }, cfg, { fetch: f, onProgress() {} });
    expect(r.truncated).toBe(2);
  });

  it('upload failure and create failure are reported', async () => {
    let r = mk({ upload: () => new Response('x', { status: 500 }) });
    await expect(runIntake(input, cfg, { fetch: r.f, onProgress() {} })).rejects.toMatchObject({ code: 'upload' });
    r = mk({ cars: () => json({ error: 'x' }, 500) });
    await expect(runIntake(input, cfg, { fetch: r.f, onProgress() {} })).rejects.toMatchObject({ code: 'create' });
  });
});
