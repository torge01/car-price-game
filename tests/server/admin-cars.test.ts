// @vitest-environment node
import { randomUUID } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDb, seedDay, testDb } from '../helpers/db';
import { approveCar, deleteDraft, getCarForEdit, listDrafts, listScheduledCars, listUpcoming, pullCar, updateCar } from '@/server/admin/cars';
import { EMPTY_SPECS } from '@/lib/specs';
import { getTodayState } from '@/server/game';
import { istanbulDate } from '@/lib/day';

const db = testDb();
beforeEach(() => resetDb(db));

describe('listUpcoming', () => {
  it('counts approved and pulled, not drafts, and marks 5-car days live', async () => {
    await seedDay(db, '2026-12-07', [1, 2, 3, 4, 5].map((n) => n * 100_000), {
      status: ['approved', 'approved', 'approved', 'approved', 'pulled'],
    });
    await seedDay(db, '2026-12-08', [100_000, 200_000]);
    const { error } = await db.from('cars').insert({ status: 'draft', play_date: '2026-12-08', position: 3 });
    expect(error).toBeNull();

    expect(await listUpcoming(db, '2026-12-07', 3)).toEqual([
      { date: '2026-12-07', filled: 5, live: true, zorFilled: 0, zorLive: false },
      { date: '2026-12-08', filled: 2, live: false, zorFilled: 0, zorLive: false },
      { date: '2026-12-09', filled: 0, live: false, zorFilled: 0, zorLive: false },
    ]);
  });

  it('rolls over month and year ends', async () => {
    const rows = await listUpcoming(db, '2026-12-30', 3);
    expect(rows.map((r) => r.date)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });
});

describe('listDrafts', () => {
  it('returns drafts only, newest first', async () => {
    await seedDay(db, '2026-12-07', [100_000]);
    const a = await db.from('cars').insert({ status: 'draft', title: 'Eski' }).select('id').single();
    await new Promise((r) => setTimeout(r, 20));
    const b = await db.from('cars').insert({ status: 'draft', title: 'Yeni' }).select('id').single();
    const drafts = await listDrafts(db);
    expect(drafts.map((d) => d.id)).toEqual([b.data!.id, a.data!.id]);
    expect(drafts[0]).toMatchObject({ title: 'Yeni' });
    expect(typeof drafts[0].createdAt).toBe('string');
  });
});

type P = { path: string; width: number; height: number };
const photo = (n: number): P => ({ path: `t13/${n}-${randomUUID()}.webp`, width: 100, height: 80 });
const cleanup: { bucket: string; path: string }[] = [];

async function put(bucket: 'photos' | 'uploads', path: string) {
  const { error } = await db.storage.from(bucket).upload(path, Buffer.from('x'), { contentType: 'image/webp', upsert: true });
  expect(error).toBeNull();
  cleanup.push({ bucket, path });
}
async function exists(bucket: 'photos' | 'uploads', path: string) {
  const { data } = await db.storage.from(bucket).list(path.split('/').slice(0, -1).join('/'));
  return !!data?.some((f) => f.name === path.split('/').pop());
}
async function draft(over: Record<string, unknown> = {}): Promise<string> {
  const { data, error } = await db.from('cars').insert({ status: 'draft', title: 'Taslak', ...over }).select('id').single();
  expect(error).toBeNull();
  return data!.id as string;
}
const row = async (id: string) => (await db.from('cars').select('*').eq('id', id).single()).data!;
async function guess(carId: string) {
  const { error } = await db.from('guesses').insert({ player_id: randomUUID(), car_id: carId, guess: 100_000, multiplier: 1.5 });
  expect(error).toBeNull();
}

afterEach(async () => {
  for (const c of cleanup.splice(0)) await db.storage.from(c.bucket).remove([c.path]);
  vi.restoreAllMocks();
});

describe('updateCar', () => {
  it('changes the price while there are no guesses, locks it after the first guess, still edits text', async () => {
    const id = await draft({ price: 100_000 });
    expect(await updateCar(db, id, { price: 250_000 })).toEqual({ ok: true });
    expect((await row(id)).price).toBe(250_000);
    await guess(id);
    expect(await updateCar(db, id, { price: 300_000 })).toEqual({ ok: false, error: 'price_locked' });
    expect((await row(id)).price).toBe(250_000);
    expect(await updateCar(db, id, { price: 250_000, description: 'Yeni' })).toEqual({ ok: true });
    expect(await updateCar(db, id, { description: 'Daha yeni' })).toEqual({ ok: true });
    expect((await row(id)).description).toBe('Daha yeni');
  });

  it('a locked price rejects the whole patch (atomic)', async () => {
    const id = await draft({ price: 100_000, title: 'A' });
    await guess(id);
    expect(await updateCar(db, id, { price: 1_000_000, title: 'B' })).toEqual({ ok: false, error: 'price_locked' });
    expect((await row(id)).title).toBe('A');
  });

  it('validates price bounds and integrality', async () => {
    const id = await draft();
    for (const price of [999, 10_000_000_001, 1500.5, Number.NaN, '5000' as unknown as number]) {
      expect(await updateCar(db, id, { price })).toEqual({ ok: false, error: 'invalid_price' });
    }
    expect(await updateCar(db, id, { price: 1_000 })).toEqual({ ok: true });
    expect(await updateCar(db, id, { price: 10_000_000_000 })).toEqual({ ok: true });
  });

  it('validates calendar dates and position', async () => {
    const id = await draft();
    for (const patch of [{ listedOn: '2026-99-99' }, { listedOn: '2026-02-30' }, { listedOn: 'yarın' }, { playDate: '2026-13-01' }, { playDate: '2026-2-3' }]) {
      expect(await updateCar(db, id, patch)).toEqual({ ok: false, error: 'invalid_date' });
    }
    for (const position of [0, 6, 1.5]) {
      expect(await updateCar(db, id, { position })).toEqual({ ok: false, error: 'invalid_position' });
    }
    expect(await updateCar(db, id, { listedOn: '2024-02-29', playDate: '2026-12-20', position: 5 })).toEqual({ ok: true });
  });

  it('maps a taken slot to slot_taken', async () => {
    const a = await draft();
    const b = await draft();
    expect(await updateCar(db, a, { playDate: '2030-01-01', position: 2 })).toEqual({ ok: true });
    expect(await updateCar(db, b, { playDate: '2030-01-01', position: 2 })).toMatchObject({ ok: false, error: 'slot_taken' });
  });

  it('returns not_found for an unknown id', async () => {
    expect(await updateCar(db, randomUUID(), { title: 'x' })).toEqual({ ok: false, error: 'not_found' });
  });

  it('keeps an approved car approved when edited, and refuses to clear its slot', async () => {
    const [id] = await seedDay(db, '2030-02-02', [100_000]);
    expect(await updateCar(db, id, { title: 'Düzeltildi' })).toEqual({ ok: true });
    expect((await row(id)).status).toBe('approved');
    for (const patch of [{ playDate: null }, { position: null }, { playDate: null, position: null }]) {
      expect(await updateCar(db, id, patch)).toEqual({ ok: false, error: 'no_slot' });
    }
    expect(await row(id)).toMatchObject({ play_date: '2030-02-02', position: 1 });
  });

  it('locks the slot of pulled cars, of approved cars that are live or have guesses; frees future unplayed ones', async () => {
    const [pulled] = await seedDay(db, '2030-02-10', [100_000], { status: ['pulled'] });
    expect(await updateCar(db, pulled, { playDate: null, position: null })).toEqual({ ok: false, error: 'no_slot' });
    expect(await updateCar(db, pulled, { position: null })).toEqual({ ok: false, error: 'no_slot' });
    expect(await updateCar(db, pulled, { position: 4 })).toEqual({ ok: false, error: 'slot_locked' });
    expect(await updateCar(db, pulled, { playDate: '2030-02-11' })).toEqual({ ok: false, error: 'slot_locked' });
    expect(await updateCar(db, pulled, { playDate: '2030-02-10', position: 1, title: 'ok' })).toEqual({ ok: true });
    expect(await row(pulled)).toMatchObject({ play_date: '2030-02-10', position: 1 });

    const [withGuess] = await seedDay(db, '2030-02-12', [100_000]);
    await guess(withGuess);
    expect(await updateCar(db, withGuess, { playDate: '2030-02-13' })).toEqual({ ok: false, error: 'slot_locked' });

    const [today] = await seedDay(db, istanbulDate(), [100_000]);
    expect(await updateCar(db, today, { position: 5 })).toEqual({ ok: false, error: 'slot_locked' });
    expect(await updateCar(db, today, { playDate: '2031-01-01' })).toEqual({ ok: false, error: 'slot_locked' });

    const [future] = await seedDay(db, '2030-02-14', [100_000]);
    expect(await updateCar(db, future, { playDate: '2030-02-15', position: 2 })).toEqual({ ok: true });
    expect(await row(future)).toMatchObject({ status: 'approved', play_date: '2030-02-15', position: 2 });
  });

  it('reports which car holds a taken slot', async () => {
    const [holder] = await seedDay(db, '2030-02-20', [100_000]);
    await db.from('cars').update({ title: 'Tutan Araba' }).eq('id', holder);
    const b = await draft();
    expect(await updateCar(db, b, { playDate: '2030-02-20', position: 1 })).toEqual({
      ok: false, error: 'slot_taken', blocker: { id: holder, title: 'Tutan Araba' },
    });
  });

  it('clears a draft price with null but not an approved one', async () => {
    const d = await draft({ price: 5000 });
    expect(await updateCar(db, d, { price: null })).toEqual({ ok: true });
    expect((await row(d)).price).toBeNull();
    const [a] = await seedDay(db, '2030-02-21', [100_000]);
    expect(await updateCar(db, a, { price: null })).toEqual({ ok: false, error: 'invalid_price' });
  });

  it('allows clearing the slot of a draft', async () => {
    const id = await draft({ play_date: '2030-03-03', position: 1 });
    expect(await updateCar(db, id, { playDate: null, position: null })).toEqual({ ok: true });
    expect(await row(id)).toMatchObject({ play_date: null, position: null });
  });

  describe('photos', () => {
    it('reorders, rejects anything that is not an existing entry, and deletes removed files after the update', async () => {
      const [p1, p2, p3] = [photo(1), photo(2), photo(3)];
      for (const p of [p1, p2, p3]) await put('photos', p.path);
      const id = await draft({ photos: [p1, p2, p3] });

      expect(await updateCar(db, id, { photos: [p3, p1, p2] })).toEqual({ ok: true });
      expect((await row(id)).photos).toEqual([p3, p1, p2]);

      for (const bad of [
        [{ ...p1, width: 5 }, p2, p3],
        [p1, p2, { path: 'evil/other.webp', width: 100, height: 80 }],
        [p1, p1, p2],
        [p1, p2, p3, p3],
        'x' as unknown as P[],
      ]) {
        expect(await updateCar(db, id, { photos: bad })).toEqual({ ok: false, error: 'invalid_photos' });
      }
      expect((await row(id)).photos).toEqual([p3, p1, p2]);
      expect(await exists('photos', p2.path)).toBe(true);

      expect(await updateCar(db, id, { photos: [p1] })).toEqual({ ok: true });
      expect((await row(id)).photos).toEqual([p1]);
      expect(await exists('photos', p1.path)).toBe(true);
      expect(await exists('photos', p2.path)).toBe(false);
      expect(await exists('photos', p3.path)).toBe(false);
    });

    it('keeps the files when the update fails', async () => {
      const [p1, p2] = [photo(1), photo(2)];
      for (const p of [p1, p2]) await put('photos', p.path);
      const a = await draft({ photos: [p1, p2], play_date: '2030-04-04', position: 1 });
      const b = await draft();
      await updateCar(db, b, { playDate: '2030-04-05', position: 1 });
      expect(await updateCar(db, a, { photos: [p1], playDate: '2030-04-05', position: 1 })).toMatchObject({ ok: false, error: 'slot_taken' });
      expect(await exists('photos', p2.path)).toBe(true);
      expect((await row(a)).photos).toEqual([p1, p2]);
    });

    it('does not allow removing every photo of an approved car', async () => {
      const [id] = await seedDay(db, '2030-05-05', [100_000]);
      expect(await updateCar(db, id, { photos: [] })).toEqual({ ok: false, error: 'invalid_photos' });
      const d = await draft({ photos: [photo(1)] });
      expect(await updateCar(db, d, { photos: [] })).toEqual({ ok: true });
    });

    it('re-keys per-photo warnings to the new order', async () => {
      const [p1, p2, p3] = [photo(1), photo(2), photo(3)];
      // input photo 1 was dropped, so stored p1/p2/p3 = inputs 0/2/3; input 3 (p3) had no plate scan
      const id = await draft({ photos: [p1, p2, p3], ai_warnings: ['html_failed', 'photo_dropped:1', 'detect_failed:3'] });
      expect(await updateCar(db, id, { photos: [p3, p1] })).toEqual({ ok: true });
      const w = (await row(id)).ai_warnings as string[];
      expect(w).toContain('html_failed');
      expect(w).toContain('detect_failed:0');
      expect(w).toContain('lost_photo:photo_dropped:1');
      expect(w).not.toContain('detect_failed:3');
      expect(await updateCar(db, id, { photos: [p1, p3] })).toEqual({ ok: true });
      expect(((await row(id)).ai_warnings as string[])).toContain('detect_failed:1');
    });
  });

  it('validates text and specs fields', async () => {
    const id = await draft();
    expect(await updateCar(db, id, { title: 5 as unknown as string })).toEqual({ ok: false, error: 'invalid_field' });
    expect(await updateCar(db, id, { specs: { year: 'x' } as never })).toEqual({ ok: false, error: 'invalid_field' });
    expect(await updateCar(db, id, { city: null, district: 'Kadıköy', title: 'Yeni' })).toEqual({ ok: true });
  });

  it('stores the new detail fields and rejects a text ağır hasar value', async () => {
    const id = await draft();
    const specs = { ...EMPTY_SPECS, heavyDamage: true, engineSize: '1461 cc', series: 'Megane' };
    expect(await updateCar(db, id, { specs })).toEqual({ ok: true });
    expect((await row(id)).specs).toEqual(specs);
    expect(await updateCar(db, id, { specs: { ...EMPTY_SPECS, heavyDamage: 'Evet' } as never })).toEqual({ ok: false, error: 'invalid_field' });
  });

  it('accepts an old-shape specs object and stores it with the new fields filled in', async () => {
    const id = await draft();
    const old = { year: 2018, km: 1000, fuel: null, gearbox: null, color: null, bodyType: null, enginePower: null,
      drivetrain: null, paintedParts: [], changedParts: [], damageRecordTL: null, sellerType: null };
    expect(await updateCar(db, id, { specs: old as never })).toEqual({ ok: true });
    expect((await row(id)).specs).toEqual({ ...EMPTY_SPECS, year: 2018, km: 1000 });
  });

  it('loads an old car for editing with the new fields as null', async () => {
    const id = await draft({ specs: { year: 2018 } });
    const car = await getCarForEdit(db, id);
    expect(car!.specs).toEqual({ ...EMPTY_SPECS, year: 2018 });
  });
});

describe('approveCar', () => {
  it('reports every missing requirement at once', async () => {
    const id = await draft({ title: '' });
    expect(await approveCar(db, id)).toEqual({ ok: false, errors: ['no_price', 'no_title', 'no_photos', 'no_slot'] });
  });

  it('rejects more than 12 photos', async () => {
    const photos = Array.from({ length: 13 }, (_, i) => photo(i));
    const id = await draft({ photos, price: 100_000, play_date: '2030-06-06', position: 1 });
    expect(await approveCar(db, id)).toEqual({ ok: false, errors: ['too_many_photos'] });
  });

  it('approves a valid draft, deletes its originals and clears source_paths', async () => {
    const src = [`t13/${randomUUID()}.jpg`, `t13/${randomUUID()}.html`];
    for (const s of src) await put('uploads', s);
    const id = await draft({ photos: [photo(1)], price: 100_000, play_date: '2030-06-07', position: 3, source_paths: src });
    expect(await approveCar(db, id)).toEqual({ ok: true });
    expect(await row(id)).toMatchObject({ status: 'approved', source_paths: [] });
    for (const s of src) expect(await exists('uploads', s)).toBe(false);
  });

  it('only works from draft', async () => {
    const [id] = await seedDay(db, '2030-06-08', [100_000]);
    expect(await approveCar(db, id)).toEqual({ ok: false, errors: ['not_draft'] });
    const [pulled] = await seedDay(db, '2030-06-09', [100_000], { status: ['pulled'] });
    expect(await approveCar(db, pulled)).toEqual({ ok: false, errors: ['not_draft'] });
    expect((await row(pulled)).status).toBe('pulled');
  });

  it('returns not_found for an unknown id', async () => {
    expect(await approveCar(db, randomUUID())).toEqual({ ok: false, errors: ['not_found'] });
  });

  it('stays approved when the originals cannot be deleted, and keeps the paths for a later sweep', async () => {
    const src = [`t13/${randomUUID()}.jpg`];
    const id = await draft({ photos: [photo(1)], price: 100_000, play_date: '2030-06-10', position: 1, source_paths: src });
    const real = db.storage.from.bind(db.storage);
    vi.spyOn(db.storage, 'from').mockImplementation((bucket: string) => {
      const b = real(bucket);
      if (bucket === 'uploads') return { ...b, remove: async () => ({ data: null, error: new Error('boom') }) } as unknown as typeof b;
      return b;
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await approveCar(db, id)).toEqual({ ok: true });
    expect(log).toHaveBeenCalled();
    expect(await row(id)).toMatchObject({ status: 'approved', source_paths: src });
  });
});

describe('pullCar', () => {
  it('removes an approved car from the live day', async () => {
    const date = istanbulDate();
    const ids = await seedDay(db, date, [100_000, 200_000, 300_000, 400_000, 500_000]);
    const before = await getTodayState(db, randomUUID());
    expect(before.status === 'live' && before.cars.map((c) => c.id)).toContain(ids[2]);
    await pullCar(db, ids[2]);
    expect((await row(ids[2])).status).toBe('pulled');
    const after = await getTodayState(db, randomUUID());
    expect(after.status).toBe('live');
    if (after.status === 'live') expect(after.cars.map((c) => c.id)).toEqual(ids.filter((_, i) => i !== 2));
  });

  it('frees its slot: a replacement takes the same day and position, and players see it there', async () => {
    const date = istanbulDate();
    const ids = await seedDay(db, date, [100_000, 200_000, 300_000, 400_000, 500_000]);
    await guess(ids[4]);
    await pullCar(db, ids[4]);
    const repl = await draft({ price: 600_000, photos: [{ path: 'r.webp', width: 1, height: 1 }] });
    expect(await updateCar(db, repl, { playDate: date, position: 5 })).toEqual({ ok: true });
    expect(await approveCar(db, repl)).toEqual({ ok: true });
    const after = await getTodayState(db, randomUUID());
    if (after.status !== 'live') throw new Error('day should be live');
    expect(after.cars.map((c) => [c.position, c.id])).toEqual([...ids.slice(0, 4).map((id, i) => [i + 1, id]), [5, repl]]);
    // The removed car keeps its record (and its guesses) in place.
    expect(await row(ids[4])).toMatchObject({ status: 'pulled', play_date: date, position: 5 });
  });

  it('still allows only one live car per slot, and names that car (not the removed one) when blocked', async () => {
    const [old] = await seedDay(db, '2030-07-08', [100_000]);
    await pullCar(db, old);
    const repl = await draft({ title: 'Yeni Araba' });
    expect(await updateCar(db, repl, { playDate: '2030-07-08', position: 1 })).toEqual({ ok: true });
    const third = await draft();
    expect(await updateCar(db, third, { playDate: '2030-07-08', position: 1 })).toEqual({
      ok: false, error: 'slot_taken', blocker: { id: repl, title: 'Yeni Araba' },
    });
  });

  it('counts a removed car and its replacement as one filled slot, and lists the live one first', async () => {
    const ids = await seedDay(db, '2030-07-09', [1, 2, 3, 4, 5].map((n) => n * 100_000));
    await pullCar(db, ids[4]);
    const repl = await draft({ price: 600_000, photos: [{ path: 'r.webp', width: 1, height: 1 }] });
    expect(await updateCar(db, repl, { playDate: '2030-07-09', position: 5 })).toEqual({ ok: true });
    expect(await approveCar(db, repl)).toEqual({ ok: true });
    expect((await listUpcoming(db, '2030-07-09', 1))[0]).toEqual({ date: '2030-07-09', filled: 5, live: true, zorFilled: 0, zorLive: false });
    const five = (await listScheduledCars(db, '2030-07-09', '2030-07-09')).filter((c) => c.position === 5);
    expect(five.map((c) => [c.id, c.status])).toEqual([[repl, 'approved'], [ids[4], 'pulled']]);
  });

  it('throws unless the car is approved', async () => {
    const d = await draft();
    await expect(pullCar(db, d)).rejects.toThrow(/not approved/);
    const [p] = await seedDay(db, '2030-07-07', [100_000], { status: ['pulled'] });
    await expect(pullCar(db, p)).rejects.toThrow(/not approved/);
    await expect(pullCar(db, randomUUID())).rejects.toThrow(/not approved/);
  });
});

describe('deleteDraft', () => {
  const put = async (bucket: 'photos' | 'uploads', path: string) => {
    const { error } = await db.storage.from(bucket).upload(path, Buffer.from('x'), { contentType: 'image/webp' });
    expect(error).toBeNull();
  };
  const exists = async (bucket: 'photos' | 'uploads', path: string) => !(await db.storage.from(bucket).download(path)).error;

  it('deletes the draft row and its photos and uploaded originals', async () => {
    const pPath = `${randomUUID()}.webp`;
    const uPath = `t-del/${randomUUID()}.jpg`;
    await put('photos', pPath);
    await put('uploads', uPath);
    const id = await draft({ photos: [{ path: pPath, width: 1, height: 1 }], source_paths: [uPath] });
    expect(await deleteDraft(db, id)).toEqual({ ok: true });
    expect((await db.from('cars').select('id').eq('id', id)).data).toEqual([]);
    expect(await exists('photos', pPath)).toBe(false);
    expect(await exists('uploads', uPath)).toBe(false);
  });

  it('refuses approved and pulled cars and leaves them and their files alone', async () => {
    const ids = await seedDay(db, '2030-07-07', [100_000, 200_000], { status: ['approved', 'pulled'] });
    for (const id of ids) expect(await deleteDraft(db, id)).toEqual({ ok: false, error: 'not_draft' });
    expect((await db.from('cars').select('id').in('id', ids)).data).toHaveLength(2);
  });

  it('reports not_found for an unknown id', async () => {
    expect(await deleteDraft(db, randomUUID())).toEqual({ ok: false, error: 'not_found' });
  });

  it('still succeeds when file cleanup fails (logged)', async () => {
    const id = await draft({ photos: [{ path: 'x.webp', width: 1, height: 1 }], source_paths: ['a/b.jpg'] });
    const real = db.storage.from.bind(db.storage);
    vi.spyOn(db.storage, 'from').mockImplementation((bucket: string) => {
      const b = real(bucket);
      return { ...b, remove: async () => ({ data: null, error: new Error('boom') }) } as unknown as typeof b;
    });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await deleteDraft(db, id)).toEqual({ ok: true });
    expect(log).toHaveBeenCalled();
    expect((await db.from('cars').select('id').eq('id', id)).data).toEqual([]);
  });
});

describe('listScheduledCars', () => {
  it('lists every status in the range ordered by date and position, with title and photo count', async () => {
    const ids = await seedDay(db, '2026-12-08', [100_000, 200_000, 300_000], { status: ['approved', 'pulled', 'approved'] });
    const d = await db.from('cars').insert({ status: 'draft', title: 'Taslak', play_date: '2026-12-09', position: 1 }).select('id').single();
    await seedDay(db, '2026-12-01', [100_000]); // outside the range
    const rows = await listScheduledCars(db, '2026-12-08', '2026-12-09');
    expect(rows.map((r) => [r.playDate, r.position, r.status, r.id])).toEqual([
      ['2026-12-08', 1, 'approved', ids[0]],
      ['2026-12-08', 2, 'pulled', ids[1]],
      ['2026-12-08', 3, 'approved', ids[2]],
      ['2026-12-09', 1, 'draft', d.data!.id],
    ]);
    expect(rows[0]).toMatchObject({ title: 'Test Araç 1' });
  });
  it('includes pulled and played cars when asked for the past', async () => {
    await seedDay(db, '2026-12-01', [100_000, 200_000], { status: ['pulled', 'approved'] });
    expect((await listScheduledCars(db, '2026-11-30', '2026-12-02')).map((r) => r.status)).toEqual(['pulled', 'approved']);
  });
});

describe('zor cars (step 0)', () => {
  it('listUpcoming counts both modes', async () => {
    const P = [1, 2, 3, 4, 5].map((n) => n * 100_000);
    await seedDay(db, '2026-12-07', P);
    await seedDay(db, '2026-12-07', P.slice(0, 3), { mode: 'zor' });
    await seedDay(db, '2026-12-08', P.slice(0, 2), { mode: 'zor' });
    expect(await listUpcoming(db, '2026-12-07', 2)).toEqual([
      { date: '2026-12-07', filled: 5, live: true, zorFilled: 3, zorLive: false },
      { date: '2026-12-08', filled: 0, live: false, zorFilled: 2, zorLive: false },
    ]);
  });

  it('moves a draft to zor and back', async () => {
    const id = await draft();
    expect(await updateCar(db, id, { mode: 'zor' })).toEqual({ ok: true });
    expect((await row(id)).mode).toBe('zor');
    expect(await updateCar(db, id, { mode: 'regular' })).toEqual({ ok: true });
    expect((await row(id)).mode).toBe('regular');
  });

  it('rejects an unknown mode', async () => {
    const id = await draft();
    expect(await updateCar(db, id, { mode: 'hard' as never })).toEqual({ ok: false, error: 'invalid_mode' });
    expect((await row(id)).mode).toBe('regular');
  });

  it('a mode change is a slot change', async () => {
    const [today] = await seedDay(db, istanbulDate(), [100_000]);
    expect(await updateCar(db, today, { mode: 'zor' })).toEqual({ ok: false, error: 'slot_locked' });
    const [future] = await seedDay(db, '2030-03-02', [100_000]);
    await guess(future);
    expect(await updateCar(db, future, { mode: 'zor' })).toEqual({ ok: false, error: 'slot_locked' });
    expect((await row(future)).mode).toBe('regular');
  });

  it('slot_taken in the target mode', async () => {
    const holders = await seedDay(db, '2030-03-01', [100_000, 200_000], { mode: 'zor' });
    const b = await draft({ play_date: '2030-03-01', position: 2 });
    expect(await updateCar(db, b, { mode: 'zor' })).toEqual({
      ok: false, error: 'slot_taken', blocker: { id: holders[1], title: 'Zor Araç 2' },
    });
  });

  it('listScheduledCars and getCarForEdit include mode', async () => {
    const [id] = await seedDay(db, '2030-03-03', [100_000], { mode: 'zor' });
    expect((await listScheduledCars(db, '2030-03-03', '2030-03-03'))[0]).toMatchObject({ mode: 'zor' });
    expect(await getCarForEdit(db, id)).toMatchObject({ mode: 'zor' });
  });

  it('a zor car in the same slot does not block a regular draft', async () => {
    await seedDay(db, '2030-02-20', [100_000], { mode: 'zor' });
    const b = await draft();
    expect(await updateCar(db, b, { playDate: '2030-02-20', position: 1 })).toEqual({ ok: true });
  });

  it('names the blocker of the same mode', async () => {
    const [holder] = await seedDay(db, '2030-02-21', [100_000]);
    await db.from('cars').update({ title: 'Tutan Araba' }).eq('id', holder);
    await seedDay(db, '2030-02-21', [100_000], { mode: 'zor' });
    const b = await draft();
    expect(await updateCar(db, b, { playDate: '2030-02-21', position: 1 })).toEqual({
      ok: false, error: 'slot_taken', blocker: { id: holder, title: 'Tutan Araba' },
    });
  });
});
