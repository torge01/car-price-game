// @vitest-environment node
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { ensureDayMosaic, historyDates, loadMosaicDay, mosaicStatus } from '@/server/mosaic/build';
import { fingerprint, mosaicBase, tilesPath } from '@/server/mosaic/names';
import { resetDb, seedDay, testDb } from '../helpers/db';

const db = testDb();
const date = '2026-12-07';
const today = '2026-12-07';
const PRICES = [1_650_000, 800_000, 950_000, 1_200_000, 2_000_000];
const COLORS = [[200, 40, 40], [40, 160, 60], [40, 60, 200], [220, 200, 40], [120, 120, 120]];

/** A 320×240 two-colour test photo. */
async function photo(i: number): Promise<Buffer> {
  const [r, g, b] = COLORS[i % COLORS.length];
  return sharp({ create: { width: 320, height: 240, channels: 3, background: { r, g, b } } })
    .composite([{ input: { create: { width: 160, height: 240, channels: 3, background: { r: 255 - r, g: 255 - g, b: 255 - b } } }, left: 0, top: 0 }])
    .webp().toBuffer();
}

async function uploadPhotos(n: number) {
  for (let i = 0; i < n; i++) {
    const up = await db.storage.from('photos').upload(`test/car${i + 1}.webp`, await photo(i), { contentType: 'image/webp', upsert: true });
    if (up.error) throw up.error;
  }
}

async function list(folder: string): Promise<string[]> {
  const { data, error } = await db.storage.from('photos').list(folder, { limit: 1000 });
  if (error) throw error;
  return (data ?? []).filter((e) => e.id !== null).map((e) => e.name);
}

async function clearMosaics() {
  for (const folder of [`mosaic/${date}`, 'mosaic/tiles']) {
    const names = await list(folder);
    if (names.length) await db.storage.from('photos').remove(names.map((n) => `${folder}/${n}`));
  }
}

beforeEach(async () => {
  await resetDb(db);
  await clearMosaics();
  await uploadPhotos(5);
});
afterAll(clearMosaics);

describe('ensureDayMosaic', () => {
  it('a complete day gets four images under its fingerprint, each under 2 MB, plus the day tile sheet', async () => {
    await seedDay(db, date, PRICES);
    expect(await ensureDayMosaic(db, date, { today })).toBe('built');
    const { cars } = await loadMosaicDay(db, date);
    const fp = fingerprint(cars);
    const names = await list(`mosaic/${date}`);
    expect(names.sort()).toEqual([`${fp}-tall-near.webp`, `${fp}-tall.webp`, `${fp}-wide-near.webp`, `${fp}-wide.webp`]);
    for (const n of names) {
      const dl = await db.storage.from('photos').download(`mosaic/${date}/${n}`);
      expect(dl.data!.size).toBeLessThan(2 * 1024 * 1024);
    }
    const tall = await db.storage.from('photos').download(`${mosaicBase(date, fp)}-tall.webp`);
    const meta = await sharp(Buffer.from(await tall.data!.arrayBuffer())).metadata();
    expect([meta.width, meta.height]).toEqual([1120, 2440]);
    expect(await list('mosaic/tiles')).toContain(tilesPath(date).split('/').pop());
  });

  it('a second call finds the images already there', async () => {
    await seedDay(db, date, PRICES);
    await ensureDayMosaic(db, date, { today });
    expect(await ensureDayMosaic(db, date, { today })).toBe('exists');
  });

  it('a day without 5 approved cars is not built', async () => {
    await seedDay(db, date, PRICES, { status: ['approved', 'approved', 'approved', 'approved', 'pulled'] });
    expect(await ensureDayMosaic(db, date, { today })).toBe('incomplete');
    expect(await list(`mosaic/${date}`)).toEqual([]);
  });

  it('a pulled and replaced car gives a new fingerprint, and the rebuild removes the old images', async () => {
    const ids = await seedDay(db, date, PRICES);
    await ensureDayMosaic(db, date, { today });
    const old = fingerprint((await loadMosaicDay(db, date)).cars);
    await db.from('cars').update({ status: 'pulled' }).eq('id', ids[2]);
    expect(await ensureDayMosaic(db, date, { today })).toBe('incomplete');
    const ins = await db.from('cars').insert({
      status: 'approved', play_date: date, position: 3, title: 'Yeni', price: 900_000,
      photos: [{ path: 'test/car5.webp', width: 320, height: 240 }],
    });
    expect(ins.error).toBeNull();
    const fp = fingerprint((await loadMosaicDay(db, date)).cars);
    expect(fp).not.toBe(old);
    expect(await ensureDayMosaic(db, date, { today })).toBe('built');
    const names = await list(`mosaic/${date}`);
    expect(names).toHaveLength(4);
    expect(names.every((n) => n.startsWith(fp))).toBe(true);
  });

  it('if the cars change while a build runs, its now-outdated images are not left behind', async () => {
    const ids = await seedDay(db, date, PRICES);
    const first = fingerprint((await loadMosaicDay(db, date)).cars);
    const running = ensureDayMosaic(db, date, { today });
    await new Promise((r) => setTimeout(r, 150)); // the build has read the cars and is downloading photos
    await db.from('cars').update({ photos: [{ path: 'test/car5.webp', width: 320, height: 240 }] }).eq('id', ids[0]);
    expect(await running).toBe('built');
    expect((await list(`mosaic/${date}`)).filter((n) => n.startsWith(first))).toEqual([]);
  });

  it('a photo that cannot be downloaded is skipped; with none at all nothing is built', async () => {
    await seedDay(db, date, PRICES);
    await db.storage.from('photos').remove(['test/car2.webp']);
    expect(await ensureDayMosaic(db, date, { today })).toBe('built');
    await clearMosaics();
    await db.storage.from('photos').remove([1, 2, 3, 4, 5].map((i) => `test/car${i}.webp`));
    expect(await ensureDayMosaic(db, date, { today })).toBe('no_photos');
  });
});

describe('historyDates', () => {
  it('only days already played before the build, at most 28 days back', () => {
    const days = historyDates('2026-12-20', '2026-12-11');
    expect(days).toContain('2026-12-10');
    expect(days).toContain('2026-11-22');
    expect(days).not.toContain('2026-11-21');
    expect(days.every((d) => d < '2026-12-11')).toBe(true);
    expect(historyDates('2026-12-11', '2026-12-11')).toHaveLength(28);
    expect(historyDates('2026-12-11', '2026-12-11').every((d) => d < '2026-12-11')).toBe(true);
  });
});

describe('mosaicStatus', () => {
  it('ready with the phone image address once built; not ready before; incomplete days left out', async () => {
    await seedDay(db, date, PRICES);
    expect(await mosaicStatus(db, [date, '2026-12-08'])).toEqual({ [date]: { ready: false, url: null } });
    await ensureDayMosaic(db, date, { today });
    const fp = fingerprint((await loadMosaicDay(db, date)).cars);
    const s = await mosaicStatus(db, [date]);
    expect(s[date].ready).toBe(true);
    expect(s[date].url).toMatch(new RegExp(`/photos/mosaic/${date}/${fp}-tall\\.webp$`));
  });
});

describe('fingerprint', () => {
  it('changes when a photo changes', () => {
    const car = (p: string) => ({ id: 'a', position: 1, photos: [{ path: p }] });
    expect(fingerprint([car('x.webp')])).not.toBe(fingerprint([car('y.webp')]));
    expect(fingerprint([car('x.webp')])).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe('zor cars (step 0)', () => {
  it('a zor set on the same day does not change the mosaic', async () => {
    const reg = await seedDay(db, date, PRICES);
    const before = await loadMosaicDay(db, date);
    await seedDay(db, date, PRICES, { mode: 'zor' });
    const after = await loadMosaicDay(db, date);
    expect(after.complete).toBe(true);
    expect(after.cars.map((c) => c.id)).toEqual(reg);
    expect(fingerprint(after.cars)).toBe(fingerprint(before.cars));
  });
});
