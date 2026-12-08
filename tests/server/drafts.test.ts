// @vitest-environment node
import type Anthropic from '@anthropic-ai/sdk';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDb, testDb } from '../helpers/db';

const db = testDb();
const detect = vi.fn();
const extract = vi.fn();
vi.mock('@/server/admin/extract', async (orig) => ({ ...(await orig<object>()), extractListing: (...a: unknown[]) => extract(...a) }));
vi.mock('@/server/admin/photos', async (orig) => ({ ...(await orig<object>()), detectSensitiveRegions: (...a: unknown[]) => detect(...a) }));

const { createDraftFromUploads, DraftInputError } = await import('@/server/admin/drafts');
const ai = {} as Anthropic;
const DATE = '2026-12-07';
const uploaded: string[] = [];
const publicPaths: string[] = [];

const specs = {
  year: 2018, km: 1, fuel: null, gearbox: null, color: null, bodyType: null, enginePower: null,
  drivetrain: null, paintedParts: [], changedParts: [], damageRecordTL: null, sellerType: null,
};
const extracted = { title: 'Renault Megane 1.5 dCi', city: 'İstanbul', district: 'Kadıköy', listedOn: '2026-12-01', specs, description: 'Temiz', warnings: [] as string[] };

async function put(name: string, body: Buffer | string, contentType: string): Promise<string> {
  const path = `${DATE}/${randomUUID()}-${name}`;
  const { error } = await db.storage.from('uploads').upload(path, body, { contentType });
  if (error) throw error;
  uploaded.push(path);
  return path;
}
const photo = (fmt: 'jpeg' | 'avif') =>
  sharp({ create: { width: 1600, height: 1000, channels: 3, background: '#446688' } })[fmt]().toBuffer();

async function car(id: string) {
  const { data, error } = await db.from('cars').select('*').eq('id', id).single();
  if (error) throw error;
  for (const p of (data.photos as { path: string }[])) publicPaths.push(p.path);
  return data;
}

beforeEach(async () => {
  await resetDb(db);
  detect.mockReset().mockResolvedValue({ boxes: [], drop: false });
  extract.mockReset().mockResolvedValue({ ...extracted });
});
afterEach(async () => {
  if (uploaded.length) await db.storage.from('uploads').remove(uploaded.splice(0));
  if (publicPaths.length) await db.storage.from('photos').remove(publicPaths.splice(0));
});

describe('createDraftFromUploads', () => {
  it('builds a draft from stored html + a jpeg and an avif', async () => {
    const htmlPath = await put('listing.html', readFileSync('tests/fixtures/listing.html'), 'text/html');
    const p1 = await put('a.jpg', await photo('jpeg'), 'image/jpeg');
    const p2 = await put('b.avif', await photo('avif'), 'image/avif');
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath, photoPaths: [p1, p2] });
    const row = await car(carId);
    expect(extract).toHaveBeenCalledOnce();
    expect(extract.mock.calls[0][1]).toContain('Megane'.toUpperCase().slice(0, 3));
    expect(row.status).toBe('draft');
    expect(row.price).toBeNull();
    expect(row.title).toBe('Renault Megane 1.5 dCi');
    expect(row.city).toBe('İstanbul');
    expect(row.photos).toHaveLength(2);
    for (const p of row.photos) {
      expect(p.path).toMatch(/^[0-9a-f-]{36}\.webp$/);
      expect(p.width).toBe(1280);
      const dl = await db.storage.from('photos').download(p.path);
      expect((await sharp(Buffer.from(await dl.data!.arrayBuffer())).metadata()).format).toBe('webp');
      // Names are immutable UUIDs, so the file can be cached for a year.
      const res = await fetch(db.storage.from('photos').getPublicUrl(p.path).data.publicUrl);
      expect(res.headers.get('cache-control')).toContain('max-age=31536000');
    }
    expect(row.source_paths).toEqual([htmlPath, p1, p2]);
    expect(row.ai_warnings).toEqual([]);
  });

  it('skips dropped photos, records warnings with indexes and prefixes text warnings', async () => {
    const sized = (w: number) => sharp({ create: { width: w, height: 600, channels: 3, background: '#446688' } }).jpeg().toBuffer();
    const p1 = await put('a.jpg', await sized(1000), 'image/jpeg');
    const p2 = await put('b.jpg', await sized(1100), 'image/jpeg');
    const p3 = await put('c.jpg', await sized(1200), 'image/jpeg');
    detect.mockImplementation(async (_ai: unknown, img: Buffer) => {
      const w = (await sharp(img).metadata()).width;
      if (w === 1000) return { boxes: [], drop: true };
      if (w === 1100) return { boxes: [], drop: false, warning: 'detect_failed' };
      return { boxes: [], drop: false };
    });
    extract.mockResolvedValue({ ...extracted, warnings: ['missing:title'] });
    const htmlPath = await put('l.html', '<html><body>x</body></html>', 'text/html');
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath, photoPaths: [p1, p2, p3] });
    const row = await car(carId);
    expect(row.photos).toHaveLength(2);
    expect(row.ai_warnings).toEqual(['text:missing:title', 'photo_dropped:0', 'detect_failed:1']);
    expect(row.source_paths).toEqual([htmlPath, p1, p2, p3]);
  });

  it('records photo_failed for an undecodable or missing photo and keeps order', async () => {
    const bad = await put('bad.jpg', Buffer.from('not an image'), 'image/jpeg');
    const good = await put('good.jpg', await photo('jpeg'), 'image/jpeg');
    const missing = `${DATE}/${randomUUID()}-gone.jpg`;
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath: null, photoPaths: [bad, good, missing] });
    const row = await car(carId);
    expect(row.photos).toHaveLength(1);
    expect(row.ai_warnings).toEqual(['photo_failed:0', 'photo_failed:2']);
  });

  it('keeps input order for the photos', async () => {
    const paths: string[] = [];
    for (const w of [1500, 1400, 1300, 1200, 1100]) {
      const buf = await sharp({ create: { width: w, height: 800, channels: 3, background: '#aa3344' } }).png().toBuffer();
      paths.push(await put(`w${w}.png`, buf, 'image/png'));
    }
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath: null, photoPaths: paths });
    const row = await car(carId);
    expect(row.photos.map((p: { width: number }) => p.width)).toEqual([1280, 1280, 1280, 1200, 1100]);
  });

  it('still yields a draft when extraction fails (warnings only)', async () => {
    extract.mockResolvedValue({ ...extracted, title: '', city: null, district: null, listedOn: null, description: '', warnings: ['ai_failed'] });
    const htmlPath = await put('l.html', '<html><body>x</body></html>', 'text/html');
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath, photoPaths: [] });
    const row = await car(carId);
    expect(row.title).toBe('');
    expect(row.ai_warnings).toEqual(['text:ai_failed']);
  });

  it('survives a missing html file with an html_failed warning', async () => {
    const htmlPath = `${DATE}/${randomUUID()}-gone.html`;
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath, photoPaths: [] });
    const row = await car(carId);
    expect(extract).not.toHaveBeenCalled();
    expect(row.ai_warnings).toEqual(['html_failed']);
  });

  it('htmlPath null gives an empty-field draft with photos and no AI text call', async () => {
    const p1 = await put('a.jpg', await photo('jpeg'), 'image/jpeg');
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath: null, photoPaths: [p1] });
    const row = await car(carId);
    expect(extract).not.toHaveBeenCalled();
    expect(row.title).toBe('');
    expect(row.description).toBe('');
    expect(row.photos).toHaveLength(1);
    expect(row.source_paths).toEqual([p1]);
  });

  it('processes with concurrency 4 at most', async () => {
    const buf = await photo('jpeg');
    const paths = [];
    for (let i = 0; i < 9; i++) paths.push(await put(`p${i}.jpg`, buf, 'image/jpeg'));
    let active = 0, peak = 0;
    detect.mockImplementation(async () => {
      active++; peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 40));
      active--;
      return { boxes: [], drop: false };
    });
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath: null, photoPaths: paths });
    await car(carId);
    expect(peak).toBeGreaterThan(1);
    expect(peak).toBeLessThanOrEqual(4);
  });

  it('stops starting photos after the deadline, keeps finished ones, still inserts the draft', async () => {
    const buf = await photo('jpeg');
    const paths = [];
    for (let i = 0; i < 6; i++) paths.push(await put(`p${i}.jpg`, buf, 'image/jpeg'));
    detect.mockImplementation(async () => {
      await new Promise((r) => setTimeout(r, 300));
      return { boxes: [], drop: false };
    });
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath: null, photoPaths: paths, deadlineMs: Date.now() + 150 });
    const row = await car(carId);
    expect(row.photos).toHaveLength(4);
    expect(row.ai_warnings).toEqual(['photo_skipped_timeout:4', 'photo_skipped_timeout:5']);
    expect(row.source_paths).toEqual(paths);
  });

  it('passes detect a timeout within the remaining budget', async () => {
    const p1 = await put('a.jpg', await photo('jpeg'), 'image/jpeg');
    const p2 = await put('b.jpg', await photo('jpeg'), 'image/jpeg');
    const seen: { timeoutMs: number }[] = [];
    detect.mockImplementation(async (_a: unknown, _i: unknown, opts: { timeoutMs: number }) => { seen.push(opts); return { boxes: [], drop: false }; });
    const NOW = Date.now(); // frozen clock: the budget arithmetic is exact, not timing dependent
    const clock = vi.spyOn(Date, 'now').mockReturnValue(NOW);
    try {
      const { carId } = await createDraftFromUploads(db, ai, { htmlPath: null, photoPaths: [p1, p2], deadlineMs: NOW + 10_000 });
      await car(carId);
    } finally {
      clock.mockRestore();
    }
    // remaining = deadline + 5 s - now = 15 s; timeout = min(15 s, remaining - 2 s) = 13 s
    expect(seen).toEqual([{ timeoutMs: 13_000 }, { timeoutMs: 13_000 }]);
  });

  it('skips a photo with under 3 s of budget left when detect would start', async () => {
    const p1 = await put('a.jpg', await photo('jpeg'), 'image/jpeg');
    let now = Date.now();
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => now);
    // The download "takes" 2.3 s of fake time (no real waiting), leaving 2.8 s of the hard-stop budget.
    const slow = new Proxy(db, {
      get(t, k, r) {
        if (k !== 'storage') return Reflect.get(t, k, r);
        return { from: (b: string) => { const s = t.storage.from(b); return new Proxy(s, { get: (x, kk) => (kk === 'download' ? async (p: string) => { now += 2_300; return x.download(p); } : (x as never)[kk]) }); } };
      },
    });
    try {
      const { carId } = await createDraftFromUploads(slow, ai, { htmlPath: null, photoPaths: [p1], deadlineMs: now + 100 });
      const row = await car(carId);
      expect(detect).not.toHaveBeenCalled();
      expect(row.photos).toHaveLength(0);
      expect(row.ai_warnings).toEqual(['photo_skipped_timeout:0']);
    } finally {
      clock.mockRestore();
    }
  });

  it('runs text extraction concurrently with photos', async () => {
    const p1 = await put('a.jpg', await photo('jpeg'), 'image/jpeg');
    const htmlPath = await put('l.html', '<html><body>x</body></html>', 'text/html');
    const order: string[] = [];
    extract.mockImplementation(async () => { order.push('extract-start'); await new Promise((r) => setTimeout(r, 150)); order.push('extract-end'); return { ...extracted }; });
    detect.mockImplementation(async () => { order.push('detect'); return { boxes: [], drop: false }; });
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath, photoPaths: [p1] });
    await car(carId);
    expect(order.indexOf('detect')).toBeLessThan(order.indexOf('extract-end'));
  });

  it('rejects an empty draft', async () => {
    await expect(createDraftFromUploads(db, ai, { htmlPath: null, photoPaths: [] })).rejects.toMatchObject({ code: 'empty_draft' });
  });

  it('removes uploaded photos when the insert fails', async () => {
    const p1 = await put('a.jpg', await photo('jpeg'), 'image/jpeg');
    const removed: string[][] = [];
    const real = db.storage.from.bind(db.storage);
    const failing = new Proxy(db, {
      get(t, k, r) {
        if (k === 'from') return (tbl: string) => (tbl === 'cars' ? { insert: () => ({ select: () => ({ single: async () => ({ data: null, error: { message: 'boom' } }) }) }) } : t.from(tbl));
        if (k === 'storage') return { from: (b: string) => { const s = real(b); return b === 'photos' ? new Proxy(s, { get: (x, kk) => (kk === 'remove' ? async (p: string[]) => { removed.push(p); return x.remove(p); } : (x as never)[kk]) }) : s; } };
        return Reflect.get(t, k, r);
      },
    });
    await expect(createDraftFromUploads(failing, ai, { htmlPath: null, photoPaths: [p1] })).rejects.toThrow();
    expect(removed).toHaveLength(1);
    expect(removed[0]).toHaveLength(1);
    const left = await db.storage.from('photos').list('', { search: removed[0][0] });
    expect(left.data ?? []).toHaveLength(0);
  });

  it.each([
    ['traversal', { htmlPath: `${DATE}/${randomUUID()}-..%2f.html`, photoPaths: [] }],
    ['dotdot', { htmlPath: null, photoPaths: [`${DATE}/${randomUUID()}-a..b.jpg`] }],
    ['bad shape', { htmlPath: null, photoPaths: ['../../etc/passwd'] }],
    ['other bucket style', { htmlPath: null, photoPaths: [`${randomUUID()}.webp`] }],
    ['nested', { htmlPath: null, photoPaths: [`${DATE}/x/${randomUUID()}-a.jpg`] }],
    ['not a string', { htmlPath: null, photoPaths: [5 as unknown as string] }],
    ['too many', { htmlPath: null, photoPaths: Array.from({ length: 21 }, () => `${DATE}/${randomUUID()}-a.jpg`) }],
  ])('rejects %s with DraftInputError', async (_n, input) => {
    await expect(createDraftFromUploads(db, ai, input)).rejects.toBeInstanceOf(DraftInputError);
    const { count } = await db.from('cars').select('id', { count: 'exact', head: true });
    expect(count).toBe(0);
  });
});
