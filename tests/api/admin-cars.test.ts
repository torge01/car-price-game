// @vitest-environment node
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { resetDb, testDb } from '../helpers/db';

const TOKEN = 'a'.repeat(40);
const db = testDb();
const create = vi.fn();
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => db }));
vi.mock('@/server/admin/anthropic', () => ({ createAnthropic: () => ({ messages: { create } }) }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));

const { POST: sign } = await import('@/app/api/admin/uploads/sign/route');
const { POST: cars, maxDuration } = await import('@/app/api/admin/cars/route');

const uploaded: string[] = [];
const publicPaths: string[] = [];
const authed = { authorization: `Bearer ${TOKEN}` };

function req(url: string, body: unknown, headers: Record<string, string> = {}, raw = false) {
  return new NextRequest(`http://localhost${url}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: raw ? (body as string) : JSON.stringify(body),
  });
}

beforeEach(async () => {
  vi.stubEnv('EXTENSION_TOKEN', TOKEN);
  create.mockReset().mockImplementation(async (args: { tools: { name: string }[] }) => ({
    content: [
      args.tools[0].name === 'report_regions'
        ? { type: 'tool_use', name: 'report_regions', input: { boxes: [], drop: false } }
        : { type: 'tool_use', name: 'save_listing', input: { description: 'Temiz araç', city: 'İstanbul' } },
    ],
  }));
  await resetDb(db);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  if (uploaded.length) await db.storage.from('uploads').remove(uploaded.splice(0));
  if (publicPaths.length) await db.storage.from('photos').remove(publicPaths.splice(0));
});

describe('POST /api/admin/uploads/sign', () => {
  it('401 without a token or session', async () => {
    const res = await sign(req('/api/admin/uploads/sign', { files: [{ name: 'a.jpg', type: 'image/jpeg' }] }));
    expect(res.status).toBe(401);
  });

  it('returns signed upload urls with date/uuid-name paths, and the url accepts an upload', async () => {
    const res = await sign(req('/api/admin/uploads/sign', { files: [{ name: 'Fotoğraf 1.jpg', type: 'image/jpeg' }, { name: 'l.html', type: 'text/html' }] }, authed));
    expect(res.status).toBe(200);
    const { uploads } = await res.json();
    expect(uploads).toHaveLength(2);
    for (const u of uploads) uploaded.push(u.path);
    expect(uploads[0].path).toMatch(/^\d{4}-\d{2}-\d{2}\/[0-9a-f-]{36}-Foto_raf_1\.jpg$/);
    expect(uploads[0].token).toBeTruthy();
    const { error } = await db.storage.from('uploads').uploadToSignedUrl(uploads[0].path, uploads[0].token, Buffer.from('x'), { contentType: 'image/jpeg' });
    expect(error).toBeNull();
  });

  it('sanitises, truncates and falls back for odd names; never emits ..', async () => {
    const res = await sign(req('/api/admin/uploads/sign', { files: [
      { name: '../../x..y.jpg', type: 'image/jpeg' }, { name: '', type: 'image/png' }, { name: 'a'.repeat(200) + '.webp', type: 'image/webp' },
    ] }, authed));
    const { uploads } = await res.json();
    for (const u of uploads) uploaded.push(u.path);
    for (const u of uploads) {
      expect(u.path).toMatch(/^\d{4}-\d{2}-\d{2}\/[0-9a-f-]{36}-[A-Za-z0-9._-]+$/);
      expect(u.path).not.toContain('..');
    }
    expect(uploads[1].path).toMatch(/-file$/);
    expect(uploads[2].path.split('/')[1].length).toBeLessThanOrEqual(36 + 1 + 60);
  });

  it.each([
    ['type', { files: [{ name: 'a.exe', type: 'application/x-msdownload' }] }],
    ['svg', { files: [{ name: 'a.svg', type: 'image/svg+xml' }] }],
    ['empty', { files: [] }],
    ['too many', { files: Array.from({ length: 26 }, () => ({ name: 'a.jpg', type: 'image/jpeg' })) }],
    ['shape', { files: [{ name: 5, type: 'image/jpeg' }] }],
    ['no files', {}],
  ])('400 for %s', async (_n, body) => {
    const res = await sign(req('/api/admin/uploads/sign', body, authed));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toEqual(expect.any(String));
  });

  it('400 for invalid JSON', async () => {
    const res = await sign(req('/api/admin/uploads/sign', '{nope', authed, true));
    expect(res.status).toBe(400);
  });
});

describe('POST /api/admin/cars', () => {
  it('401 without a token or session', async () => {
    const res = await cars(req('/api/admin/cars', { htmlPath: null, photoPaths: [] }));
    expect(res.status).toBe(401);
  });

  it('exports maxDuration 60', () => expect(maxDuration).toBe(60));

  it('creates a draft with the token and returns an absolute reviewUrl', async () => {
    const path = `2026-12-07/${randomUUID()}-a.jpg`;
    const img = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#223344' } }).jpeg().toBuffer();
    await db.storage.from('uploads').upload(path, img, { contentType: 'image/jpeg' });
    uploaded.push(path);
    const res = await cars(req('/api/admin/cars', { htmlPath: null, photoPaths: [path] }, authed));
    expect(res.status).toBe(200);
    const { carId, reviewUrl } = await res.json();
    expect(reviewUrl).toBe(`http://localhost/admin/cars/${carId}`);
    const { data } = await db.from('cars').select('*').eq('id', carId).single();
    for (const p of data!.photos) publicPaths.push(p.path);
    expect(data!.status).toBe('draft');
    expect(data!.photos).toHaveLength(1);
    expect(data!.source_paths).toEqual([path]);
  });

  it.each([
    ['bad path', { htmlPath: null, photoPaths: ['../../etc/passwd'] }],
    ['bad html path', { htmlPath: 'x', photoPaths: [] }],
    ['not array', { htmlPath: null, photoPaths: 'a' }],
    ['missing', {}],
    ['too many', { htmlPath: null, photoPaths: Array.from({ length: 21 }, () => `2026-12-07/${randomUUID()}-a.jpg`) }],
  ])('400 for %s', async (_n, body) => {
    const res = await cars(req('/api/admin/cars', body, authed));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toEqual(expect.any(String));
  });

  it('400 empty_draft for no html and no photos', async () => {
    const res = await cars(req('/api/admin/cars', { htmlPath: null, photoPaths: [] }, authed));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('empty_draft');
  });

  it('still returns 200 with a warning-laden draft when the AI call rejects', async () => {
    create.mockReset().mockRejectedValue(new Error('anthropic down'));
    const html = `2026-12-07/${randomUUID()}-l.html`;
    const jpg = `2026-12-07/${randomUUID()}-a.jpg`;
    const img = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#223344' } }).jpeg().toBuffer();
    await db.storage.from('uploads').upload(html, '<html><body>Megane</body></html>', { contentType: 'text/html' });
    await db.storage.from('uploads').upload(jpg, img, { contentType: 'image/jpeg' });
    uploaded.push(html, jpg);
    const res = await cars(req('/api/admin/cars', { htmlPath: html, photoPaths: [jpg] }, authed));
    expect(res.status).toBe(200);
    const { carId } = await res.json();
    const { data } = await db.from('cars').select('*').eq('id', carId).single();
    for (const p of data!.photos) publicPaths.push(p.path);
    expect(data!.status).toBe('draft');
    expect(data!.ai_warnings.length).toBeGreaterThan(0);
  });

  it('400 for invalid JSON', async () => {
    expect((await cars(req('/api/admin/cars', 'x', authed, true))).status).toBe(400);
  });
});
