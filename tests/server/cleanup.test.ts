// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addDays, istanbulDate } from '@/lib/day';
import { resetDb, testDb } from '../helpers/db';

const db = testDb();
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => db }));

const { purgeOldMosaics, purgeOldPhotos, purgeStaleUploads } = await import('@/server/cleanup');
const { GET } = await import('@/app/api/cron/cleanup/route');

const TODAY = '2026-12-07';
const SECRET = 'k'.repeat(32);
const uploaded: string[] = [];
const photoFiles: string[] = [];

async function upload(folder: string, name: string): Promise<string> {
  const path = `${folder}/${randomUUID()}-${name}`;
  const { error } = await db.storage.from('uploads').upload(path, Buffer.from('x'), { contentType: 'image/jpeg' });
  if (error) throw error;
  uploaded.push(path);
  return path;
}

async function putPhoto(): Promise<string> {
  const path = `${randomUUID()}.webp`;
  const { error } = await db.storage.from('photos').upload(path, Buffer.from('RIFF'), { contentType: 'image/webp' });
  if (error) throw error;
  photoFiles.push(path);
  return path;
}

async function exists(bucket: 'photos' | 'uploads', path: string): Promise<boolean> {
  const { error } = await db.storage.from(bucket).download(path);
  return !error;
}

beforeEach(async () => {
  await resetDb(db);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  if (uploaded.length) await db.storage.from('uploads').remove(uploaded.splice(0));
  if (photoFiles.length) await db.storage.from('photos').remove(photoFiles.splice(0));
});

describe('purgeOldPhotos', () => {
  it('deletes photos of cars played 31 days ago and keeps those played 30 days ago', async () => {
    const old = await putPhoto();
    const edge = await putPhoto();
    const { error } = await db.from('cars').insert([
      { status: 'pulled', play_date: addDays(TODAY, -31), position: 1, photos: [{ path: old, width: 1280, height: 960 }] },
      { status: 'approved', play_date: addDays(TODAY, -30), position: 1, photos: [{ path: edge, width: 1280, height: 960 }] },
    ]);
    expect(error).toBeNull();

    expect(await purgeOldPhotos(db, TODAY)).toBe(1);

    expect(await exists('photos', old)).toBe(false);
    expect(await exists('photos', edge)).toBe(true);
    const { data } = await db.from('cars').select('play_date, photos').order('play_date');
    expect(data).toEqual([
      { play_date: addDays(TODAY, -31), photos: [] },
      { play_date: addDays(TODAY, -30), photos: [{ path: edge, width: 1280, height: 960 }] },
    ]);
  });
});

describe('purgeStaleUploads', () => {
  it('removes unreferenced uploads older than 7 days and keeps referenced and recent ones', async () => {
    const orphan = await upload(addDays(TODAY, -10), 'orphan.jpg');
    const referenced = await upload(addDays(TODAY, -10), 'draft.jpg');
    const recent = await upload(addDays(TODAY, -2), 'recent.jpg');
    const { error } = await db.from('cars').insert({ status: 'draft', source_paths: [referenced] });
    expect(error).toBeNull();

    expect(await purgeStaleUploads(db, TODAY)).toBeGreaterThanOrEqual(1);

    expect(await exists('uploads', orphan)).toBe(false);
    expect(await exists('uploads', referenced)).toBe(true);
    expect(await exists('uploads', recent)).toBe(true);
  });

  it('removes leftover source paths of approved and pulled cars and clears the column', async () => {
    const leftover = await upload(addDays(TODAY, -2), 'leftover.jpg');
    const draftSource = await upload(addDays(TODAY, -2), 'draft.jpg');
    const { error } = await db.from('cars').insert([
      { status: 'approved', play_date: TODAY, position: 1, source_paths: [leftover] },
      { status: 'draft', source_paths: [draftSource] },
    ]);
    expect(error).toBeNull();

    await purgeStaleUploads(db, TODAY);

    expect(await exists('uploads', leftover)).toBe(false);
    expect(await exists('uploads', draftSource)).toBe(true);
    const { data } = await db.from('cars').select('status, source_paths').eq('status', 'approved').single();
    expect(data?.source_paths).toEqual([]);
  });
});

describe('purgeOldMosaics', () => {
  const put = async (path: string) => {
    const { error } = await db.storage.from('photos').upload(path, Buffer.from('RIFF'), { contentType: 'image/webp', upsert: true });
    if (error) throw error;
  };
  const has = async (path: string) => {
    const i = path.lastIndexOf('/');
    const { data } = await db.storage.from('photos').list(path.slice(0, i), { limit: 1000 });
    return (data ?? []).some((e) => e.name === path.slice(i + 1));
  };

  it('day images go once their day is over (kept a day longer), tile sheets after 30 days', async () => {
    const keep = [`mosaic/${addDays(TODAY, -1)}/a-tall.webp`, `mosaic/${TODAY}/a-tall.webp`, `mosaic/tiles/${addDays(TODAY, -30)}.webp`];
    const gone = [`mosaic/${addDays(TODAY, -2)}/a-tall.webp`, `mosaic/${addDays(TODAY, -2)}/a-wide.webp`, `mosaic/tiles/${addDays(TODAY, -31)}.webp`];
    for (const p of [...keep, ...gone]) await put(p);
    expect(await purgeOldMosaics(db, TODAY)).toBe(3);
    for (const p of keep) expect(await has(p)).toBe(true);
    for (const p of gone) expect(await has(p)).toBe(false);
    await db.storage.from('photos').remove(keep);
  });
});

describe('GET /api/cron/cleanup', () => {
  const get = (auth?: string) =>
    GET(new Request('http://localhost/api/cron/cleanup', { headers: auth === undefined ? {} : { authorization: auth } }));

  it('returns 401 without the secret', async () => {
    vi.stubEnv('CRON_SECRET', SECRET);
    expect((await get()).status).toBe(401);
  });

  it('returns 401 for a wrong secret, including one that is a prefix of the real one', async () => {
    vi.stubEnv('CRON_SECRET', SECRET);
    expect((await get(`Bearer ${SECRET.slice(0, 31)}`)).status).toBe(401);
    expect((await get(`Bearer ${SECRET}x`)).status).toBe(401);
    expect((await get(`Basic ${SECRET}`)).status).toBe(401);
  });

  it('fails closed when CRON_SECRET is unset or empty', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await get('Bearer ')).status).toBe(401);
    expect((await get('Bearer undefined')).status).toBe(401);
    vi.stubEnv('CRON_SECRET', undefined as unknown as string);
    expect((await get('Bearer ')).status).toBe(401);
  });

  it('with the right secret, runs both sweeps and reports the counts', async () => {
    vi.stubEnv('CRON_SECRET', SECRET);
    const old = await upload(addDays(istanbulDate(), -10), 'old.jpg');

    const res = await get(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { photos: number; uploads: number; mosaics: number };
    expect(typeof body.photos).toBe('number');
    expect(typeof body.mosaics).toBe('number');
    expect(body.uploads).toBeGreaterThanOrEqual(1);
    expect(await exists('uploads', old)).toBe(false);
  });
});
