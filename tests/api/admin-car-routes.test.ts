// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDb, seedDay, testDb } from '../helpers/db';

const TOKEN = 'a'.repeat(40);
const ADMIN = 'owner@example.com';
const db = testDb();
let sessionUser: { email: string; email_confirmed_at: string } | null = null;
const blur = vi.fn();
const refresh = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => db }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: sessionUser } }) } }) }));
vi.mock('@/server/admin/photos', () => ({ blurStoredPhoto: (...a: unknown[]) => blur(...a) }));
vi.mock('@/server/mosaic/refresh', () => ({ refreshMosaicLater: (...a: unknown[]) => refresh(...a) }));

const patchRoute = await import('@/app/api/admin/cars/[id]/route');
const approveRoute = await import('@/app/api/admin/cars/[id]/approve/route');
const pullRoute = await import('@/app/api/admin/cars/[id]/pull/route');
const blurRoute = await import('@/app/api/admin/cars/[id]/photos/blur/route');

const asAdmin = () => { sessionUser = { email: ADMIN, email_confirmed_at: '2026-12-07T00:00:00Z' }; };
function call(handler: (r: Request, c: { params: Promise<{ id: string }> }) => Promise<Response>, id: string, body: unknown, headers: Record<string, string> = { 'content-type': 'application/json' }, method = 'POST') {
  return handler(new Request('http://localhost/x', { method, headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), { params: Promise.resolve({ id }) });
}
async function draft(over: Record<string, unknown> = {}) {
  const { data, error } = await db.from('cars').insert({ status: 'draft', title: 'T', ...over }).select('id').single();
  expect(error).toBeNull();
  return data!.id as string;
}

beforeEach(async () => {
  sessionUser = null;
  blur.mockReset().mockResolvedValue(undefined);
  refresh.mockReset();
  vi.stubEnv('EXTENSION_TOKEN', TOKEN);
  vi.stubEnv('ADMIN_EMAIL', ADMIN);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
  await resetDb(db);
});
afterEach(() => vi.unstubAllEnvs());

const routes = [
  ['PATCH', patchRoute.PATCH, { title: 'x' }],
  ['DELETE', patchRoute.DELETE, {}],
  ['approve', approveRoute.POST, {}],
  ['pull', pullRoute.POST, {}],
  ['blur', blurRoute.POST, { index: 0, box: { x: 0, y: 0, w: 0.5, h: 0.5 } }],
] as const;

describe.each(routes)('%s route auth', (_name, handler, body) => {
  it('401 with no credentials', async () => {
    expect((await call(handler, randomUUID(), body)).status).toBe(401);
  });
  it('401 with a valid extension token: session only', async () => {
    const res = await call(handler, randomUUID(), body, { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}` });
    expect(res.status).toBe(401);
  });
  it('401 for a signed-in non-admin', async () => {
    sessionUser = { email: 'other@example.com', email_confirmed_at: '2026-12-07T00:00:00Z' };
    expect((await call(handler, randomUUID(), body)).status).toBe(401);
  });
  it('415 for a non-JSON content type (form post), 400 for broken JSON', async () => {
    asAdmin();
    for (const type of ['application/x-www-form-urlencoded', 'text/plain', 'multipart/form-data; boundary=x']) {
      expect((await call(handler, randomUUID(), 'a=b', { 'content-type': type })).status).toBe(415);
    }
    expect((await call(handler, randomUUID(), 'a=b', {})).status).toBe(415);
    expect((await call(handler, randomUUID(), '{nope')).status).toBe(400);
  });
});

describe('PATCH /api/admin/cars/[id]', () => {
  it('updates, ignores non-writable keys, and maps errors to statuses', async () => {
    asAdmin();
    const id = await draft({ price: 100_000 });
    expect((await call(patchRoute.PATCH, id, { title: 'Yeni', status: 'approved', source_paths: ['x'] })).status).toBe(200);
    const row = (await db.from('cars').select('title, status, source_paths').eq('id', id).single()).data;
    expect(row).toEqual({ title: 'Yeni', status: 'draft', source_paths: [] });
    expect((await call(patchRoute.PATCH, id, { listedOn: '2026-99-99' })).status).toBe(422);
    expect((await call(patchRoute.PATCH, id, { mode: 'hard' })).status).toBe(422);
    expect((await call(patchRoute.PATCH, randomUUID(), { title: 'x' })).status).toBe(404);
    expect((await call(patchRoute.PATCH, 'not-a-uuid', { title: 'x' })).status).toBe(404);
    expect((await call(patchRoute.PATCH, id, [1])).status).toBe(400);
    await db.from('guesses').insert({ player_id: randomUUID(), car_id: id, guess: 5000, multiplier: 1.1 });
    const locked = await call(patchRoute.PATCH, id, { price: 200_000 });
    expect(locked.status).toBe(409);
    expect(await locked.json()).toEqual({ error: 'price_locked' });
  });
});

describe('DELETE /api/admin/cars/[id]', () => {
  const del = (id: string) => call(patchRoute.DELETE, id, {}, { 'content-type': 'application/json' }, 'DELETE');
  it('deletes a draft, 404 for unknown or malformed ids', async () => {
    asAdmin();
    const id = await draft();
    expect((await del(id)).status).toBe(200);
    expect((await db.from('cars').select('id').eq('id', id)).data).toEqual([]);
    expect((await del(id)).status).toBe(404);
    expect((await del('nope')).status).toBe(404);
  });
  it('409 not_draft for an approved car, which stays', async () => {
    asAdmin();
    const [id] = await seedDay(db, '2030-08-08', [100_000]);
    const r = await del(id);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: 'not_draft' });
    expect((await db.from('cars').select('id').eq('id', id)).data).toHaveLength(1);
  });
});

describe('approve and pull routes', () => {
  it('approve returns the error list, then ok; pull works once', async () => {
    asAdmin();
    const id = await draft({ title: '' });
    const bad = await call(approveRoute.POST, id, {});
    expect(bad.status).toBe(422);
    expect((await bad.json()).errors).toEqual(['no_price', 'no_title', 'no_photos', 'no_slot']);
    await db.from('cars').update({ title: 'T', price: 5000, photos: [{ path: 'a.webp', width: 1, height: 1 }], play_date: '2030-08-08', position: 1 }).eq('id', id);
    expect((await call(approveRoute.POST, id, {})).status).toBe(200);
    expect((await call(pullRoute.POST, id, {})).status).toBe(200);
    expect((await call(pullRoute.POST, id, {})).status).toBe(409);
    expect((await call(pullRoute.POST, 'nope', {})).status).toBe(404);
  });
});

describe('POST .../photos/blur', () => {
  it('validates the body and forwards index and box', async () => {
    asAdmin();
    const id = randomUUID();
    for (const b of [{}, { index: 'a', box: { x: 0, y: 0, w: 1, h: 1 } }, { index: 0, box: { x: -1, y: 0, w: 1, h: 1 } }, { index: 0, box: { x: 0, y: 0, w: 2, h: 1 } }, { index: 0 }]) {
      expect((await call(blurRoute.POST, id, b)).status).toBe(400);
    }
    expect((await call(blurRoute.POST, id, { index: 2, box: { x: 0.1, y: 0.2, w: 0.3, h: 0.4 } })).status).toBe(200);
    expect(blur).toHaveBeenCalledWith(db, id, 2, { x: 0.1, y: 0.2, w: 0.3, h: 0.4 });
  });
  it('maps the CAS conflict to 409 and other failures to 4xx/5xx', async () => {
    asAdmin();
    const id = randomUUID();
    const body = { index: 0, box: { x: 0, y: 0, w: 0.5, h: 0.5 } };
    blur.mockRejectedValueOnce(new Error('blurStoredPhoto: photo changed concurrently, retry'));
    const r = await call(blurRoute.POST, id, body);
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ error: 'conflict' });
    blur.mockRejectedValueOnce(new Error('blurStoredPhoto: photo index 5 out of range (0..1)'));
    expect((await call(blurRoute.POST, id, body)).status).toBe(422);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    blur.mockRejectedValueOnce(new Error('blurStoredPhoto: upload failed: x'));
    expect((await call(blurRoute.POST, id, body)).status).toBe(500);
  });
});

describe('day mosaic refresh after a change', () => {
  it('approve, pull, edit and blur ask for a refresh of the changed car, failures do not', async () => {
    asAdmin();
    const id = await draft({ title: '' });
    await call(approveRoute.POST, id, {});
    expect(refresh).not.toHaveBeenCalled();
    await db.from('cars').update({ title: 'T', price: 5000, photos: [{ path: 'a.webp', width: 1, height: 1 }], play_date: '2030-08-08', position: 1 }).eq('id', id);
    await call(approveRoute.POST, id, {});
    expect(refresh).toHaveBeenLastCalledWith(id);
    expect((await call(patchRoute.PATCH, id, { title: 'Yeni' })).status).toBe(200);
    expect(refresh).toHaveBeenCalledTimes(2);
    await call(pullRoute.POST, id, {});
    expect(refresh).toHaveBeenCalledTimes(3);
    await call(pullRoute.POST, id, {});
    expect(refresh).toHaveBeenCalledTimes(3);
    await call(blurRoute.POST, id, { index: 0, box: { x: 0, y: 0, w: 0.5, h: 0.5 } });
    expect(refresh).toHaveBeenCalledTimes(4);
    blur.mockRejectedValueOnce(new Error('blurStoredPhoto: photo changed concurrently, retry'));
    await call(blurRoute.POST, id, { index: 0, box: { x: 0, y: 0, w: 0.5, h: 0.5 } });
    expect(refresh).toHaveBeenCalledTimes(4);
  });
});
