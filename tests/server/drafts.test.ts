// @vitest-environment node
import type Anthropic from '@anthropic-ai/sdk';
import sharp from 'sharp';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDb, testDb } from '../helpers/db';
import { EMPTY_SPECS } from '@/lib/specs';

const db = testDb();
const extract = vi.fn();
const proc = vi.fn();
vi.mock('@/server/admin/extract', async (orig) => ({ ...(await orig<object>()), extractListing: (...a: unknown[]) => extract(...a) }));
vi.mock('@/server/admin/photos', async (orig) => ({ ...(await orig<object>()), processPhoto: (...a: unknown[]) => proc(...a) }));
const real = await vi.importActual<typeof import('@/server/admin/photos')>('@/server/admin/photos');
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const { createDraftFromUploads, DraftInputError } = await import('@/server/admin/drafts');
const aiCreate = vi.fn();
const ai = { messages: { create: aiCreate } } as unknown as Anthropic;
const DATE = '2026-12-07';
const uploaded: string[] = [];
const publicPaths: string[] = [];

const specs = { ...EMPTY_SPECS, year: 2018, km: 1 };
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
  proc.mockReset().mockImplementation(real.processPhoto);
  aiCreate.mockReset();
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

  it('prefixes text warnings and adds no photo warnings', async () => {
    const p1 = await put('a.jpg', await photo('jpeg'), 'image/jpeg');
    extract.mockResolvedValue({ ...extracted, warnings: ['missing:title'] });
    const htmlPath = await put('l.html', '<html><body>x</body></html>', 'text/html');
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath, photoPaths: [p1] });
    const row = await car(carId);
    expect(row.photos).toHaveLength(1);
    expect(row.ai_warnings).toEqual(['text:missing:title']);
  });

  it('never sends photos to the AI and blurs the top-left listing-number corner', async () => {
    const raw = Buffer.alloc(800 * 600 * 3);
    for (let y = 0; y < 600; y++) for (let x = 0; x < 800; x++) raw.fill(((x >> 2) + (y >> 2)) % 2 ? 255 : 0, (y * 800 + x) * 3, (y * 800 + x) * 3 + 3);
    const board = await sharp(raw, { raw: { width: 800, height: 600, channels: 3 } }).png().toBuffer();
    const p1 = await put('a.png', board, 'image/png');
    const p2 = await put('b.jpg', await photo('jpeg'), 'image/jpeg');
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath: null, photoPaths: [p1, p2] });
    const row = await car(carId);
    expect(aiCreate).not.toHaveBeenCalled();
    expect(proc.mock.calls.every((c) => (c[2] as { tagPatch?: boolean } | undefined)?.tagPatch === true)).toBe(true);
    const dl = await db.storage.from('photos').download(row.photos[0].path);
    const img = Buffer.from(await dl.data!.arrayBuffer());
    const spread = async (left: number, top: number) => {
      const { data } = await sharp(img).extract({ left, top, width: 150, height: 30 }).greyscale().raw().toBuffer({ resolveWithObject: true });
      const mean = data.reduce((a, b) => a + b, 0) / data.length;
      return data.reduce((a, b) => a + (b - mean) ** 2, 0) / data.length;
    };
    expect(await spread(0, 0)).toBeLessThan((await spread(600, 500)) / 10);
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
    proc.mockImplementation(async (...a: Parameters<typeof real.processPhoto>) => {
      active++; peak = Math.max(peak, active);
      await sleep(40);
      active--;
      return real.processPhoto(...a);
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
    proc.mockImplementation(async (...a: Parameters<typeof real.processPhoto>) => {
      await sleep(300);
      return real.processPhoto(...a);
    });
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath: null, photoPaths: paths, deadlineMs: Date.now() + 150 });
    const row = await car(carId);
    expect(row.photos).toHaveLength(4);
    expect(row.ai_warnings).toEqual(['photo_skipped_timeout:4', 'photo_skipped_timeout:5']);
    expect(row.source_paths).toEqual(paths);
  });

  it('runs text extraction concurrently with photos', async () => {
    const p1 = await put('a.jpg', await photo('jpeg'), 'image/jpeg');
    const htmlPath = await put('l.html', '<html><body>x</body></html>', 'text/html');
    const order: string[] = [];
    extract.mockImplementation(async () => { order.push('extract-start'); await new Promise((r) => setTimeout(r, 150)); order.push('extract-end'); return { ...extracted }; });
    proc.mockImplementation(async (...a: Parameters<typeof real.processPhoto>) => { order.push('photo'); return real.processPhoto(...a); });
    const { carId } = await createDraftFromUploads(db, ai, { htmlPath, photoPaths: [p1] });
    await car(carId);
    expect(order.indexOf('photo')).toBeLessThan(order.indexOf('extract-end'));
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
