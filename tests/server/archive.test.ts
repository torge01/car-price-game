// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { getArchiveShelf, getPastDayState, submitLateGuess } from '@/server/archive';
import { getDayResults } from '@/server/game';
import { dailyScore, multiplier } from '@/lib/scoring';
import { MAX_GUESS } from '@/lib/format';
import { resetDb, seedDay, testDb } from '../helpers/db';

const db = testDb();
const now = new Date('2026-12-12T09:00:00Z');
const date = '2026-12-10';
const PRICES = [1_650_000, 800_000, 950_000, 1_200_000, 2_000_000];

function expectOk<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  expect(r.ok).toBe(true);
  return r as Extract<T, { ok: true }>;
}

async function onDay(player: string, ids: string[], factor: number, which = [0, 1, 2, 3, 4]): Promise<void> {
  const rows = which.map((i) => ({
    player_id: player, car_id: ids[i], guess: Math.round(PRICES[i] * factor), multiplier: multiplier(Math.round(PRICES[i] * factor), PRICES[i]),
  }));
  const { error } = await db.from('guesses').insert(rows);
  if (error) throw error;
}
async function count(table: 'guesses' | 'late_guesses', player: string): Promise<number> {
  const { count: n, error } = await db.from(table).select('car_id', { count: 'exact', head: true }).eq('player_id', player);
  if (error) throw error;
  return n ?? 0;
}
async function dayStats() {
  const { data, error } = await db.rpc('day_score_stats', { d: date, p_player: randomUUID(), p_mode: 'regular' }).single();
  if (error) throw error;
  return data;
}

beforeEach(async () => {
  await resetDb(db);
});

describe('getPastDayState', () => {
  it('window edges', async () => {
    const p = randomUUID();
    await seedDay(db, '2026-12-12', PRICES);
    await seedDay(db, '2026-11-11', PRICES);
    const edge = await seedDay(db, '2026-11-12', PRICES);
    expect(await getPastDayState(db, p, '2026-12-12', 'regular', now)).toBeNull();
    expect(await getPastDayState(db, p, '2026-11-11', 'regular', now)).toBeNull();
    expect((await getPastDayState(db, p, '2026-11-12', 'regular', now))?.status).toBe('live');
    const { data: today } = await db.from('cars').select('id').eq('play_date', '2026-12-12').limit(1);
    const { data: old } = await db.from('cars').select('id').eq('play_date', '2026-11-11').limit(1);
    expect(await submitLateGuess(db, p, today![0].id, 1000, now)).toEqual({ ok: false, error: 'not_open' });
    expect(await submitLateGuess(db, p, old![0].id, 1000, now)).toEqual({ ok: false, error: 'not_open' });
    expect(edge).toHaveLength(5);
  });

  it('not live with 4 cars', async () => {
    await seedDay(db, date, PRICES.slice(0, 4));
    expect(await getPastDayState(db, randomUUID(), date, 'regular', now)).toBeNull();
  });

  it('pulled after its day', async () => {
    const ids = await seedDay(db, date, PRICES);
    await db.from('cars').update({ status: 'pulled' }).eq('id', ids[1]);
    const s = await getPastDayState(db, randomUUID(), date, 'regular', now);
    expect(s?.status).toBe('live');
    if (s?.status !== 'live') throw new Error('not live');
    expect(s.cars.map((c) => c.position)).toEqual([1, 3, 4, 5]);
  });

  it('no price before a guess', async () => {
    await seedDay(db, date, PRICES);
    const s = await getPastDayState(db, randomUUID(), date, 'regular', now);
    const json = JSON.stringify(s);
    for (const price of PRICES) expect(json).not.toContain(String(price));
    await seedDay(db, date, PRICES, { mode: 'zor' });
    const z = await getPastDayState(db, randomUUID(), date, 'zor', now);
    if (z?.status !== 'live') throw new Error('not live');
    expect(z.cars).toHaveLength(5);
    for (const c of z.cars) expect(Object.keys(c).sort()).toEqual(['id', 'photos', 'position']);
    expect(z.mosaic).toBeNull();
  });

  it('a late guess is stored apart and revealed among that day\'s guesses', async () => {
    const ids = await seedDay(db, date, PRICES);
    const [a, b, me] = [randomUUID(), randomUUID(), randomUUID()];
    for (const [pl, f] of [[a, 1.05], [b, 2.2]] as const) await onDay(pl, ids, f, [0]);
    const r = expectOk(await submitLateGuess(db, me, ids[0], Math.round(PRICES[0] * 1.2), now));
    expect(await count('late_guesses', me)).toBe(1);
    expect(await count('guesses', me)).toBe(0);
    expect(r.reveal.histogram.total).toBe(3);
    expect(r.reveal.rank).toBe(2); // better than the 2.2x guess, worse than the 1.05x one
    expect(r.results).toBeNull();
    const s = await getPastDayState(db, me, date, 'regular', now);
    if (s?.status !== 'live') throw new Error('not live');
    expect(s.reveals).toHaveLength(1);
    expect(s.reveals[0].histogram.total).toBe(3);
  });

  it('late play leaves that day\'s results alone', async () => {
    const ids = await seedDay(db, date, PRICES);
    const [a, b] = [randomUUID(), randomUUID()];
    await onDay(a, ids, 1.1);
    await onDay(b, ids, 1.6);
    const before = { mine: await getDayResults(db, a, date), stats: await dayStats() };
    const late = randomUUID();
    for (let i = 0; i < 5; i++) expectOk(await submitLateGuess(db, late, ids[i], Math.round(PRICES[i] * 1.3), now));
    expect(await getDayResults(db, a, date)).toEqual(before.mine);
    expect(await dayStats()).toEqual(before.stats);
  });

  it('same car twice returns the first reveal', async () => {
    const ids = await seedDay(db, date, PRICES);
    const me = randomUUID();
    const first = expectOk(await submitLateGuess(db, me, ids[0], 1_000_000, now));
    const second = expectOk(await submitLateGuess(db, me, ids[0], 3_000_000, now));
    expect(second.reveal.guess).toBe(first.reveal.guess);
    expect(second.reveal.guess).toBe(1_000_000);
    expect(await count('late_guesses', me)).toBe(1);
  });

  it('a slot guessed on the day is refused', async () => {
    const ids = await seedDay(db, date, PRICES);
    const me = randomUUID();
    await onDay(me, ids, 1.1, [2]);
    expect(await submitLateGuess(db, me, ids[2], 900_000, now)).toEqual({ ok: false, error: 'not_found' });

    // car 3 pulled after this player guessed it on the day, replaced at the same position
    const other = randomUUID();
    await db.from('cars').update({ status: 'pulled' }).eq('id', ids[2]);
    const { data: orig } = await db.from('cars').select('*').eq('id', ids[2]).single();
    const rest: Record<string, unknown> = { ...orig! };
    delete rest.id;
    const { data: rep, error } = await db.from('cars').insert({ ...rest, status: 'approved', title: 'Yedek' }).select('id').single();
    if (error) throw error;
    expect(await submitLateGuess(db, me, rep!.id, 900_000, now)).toEqual({ ok: false, error: 'not_found' });
    // a player with no on-day guess may play the replacement
    expectOk(await submitLateGuess(db, other, rep!.id, 900_000, now));
    expect(await count('guesses', other)).toBe(0);
    expect(await count('late_guesses', other)).toBe(1);
  });

  it('a late guess on a car keeps the slot after the car is pulled and replaced', async () => {
    const ids = await seedDay(db, date, PRICES);
    const me = randomUUID();
    const aGuess = Math.round(PRICES[2] * 1.25);
    expectOk(await submitLateGuess(db, me, ids[2], aGuess, now));
    await db.from('cars').update({ status: 'pulled' }).eq('id', ids[2]);
    const { data: orig } = await db.from('cars').select('*').eq('id', ids[2]).single();
    const rest: Record<string, unknown> = { ...orig! };
    delete rest.id;
    const { data: rep, error } = await db.from('cars').insert({ ...rest, status: 'approved', title: 'Yedek', price: 3_000_000 }).select('id').single();
    if (error) throw error;

    // the other half of the slot rule: a different car of the slot is refused
    expect(await submitLateGuess(db, me, rep!.id, 900_000, now)).toEqual({ ok: false, error: 'not_found' });
    expect(await count('late_guesses', me)).toBe(1);

    // the player keeps car A for the slot
    let s = await getPastDayState(db, me, date, 'regular', now);
    if (s?.status !== 'live') throw new Error('not live');
    expect(s.cars.map((c) => c.id)).toContain(ids[2]);
    expect(s.cars.map((c) => c.id)).not.toContain(rep!.id);
    expect(s.reveals.map((r) => r.carId)).toEqual([ids[2]]);

    // finishing the day scores slot 3 with A's multiplier
    const f = [1.1, 0.9, 0, 1.4, 1.2];
    let last;
    for (const i of [0, 1, 3, 4]) last = expectOk(await submitLateGuess(db, me, ids[i], Math.round(PRICES[i] * f[i]), now));
    const mults = [0, 1, 2, 3, 4].map((i) => (i === 2 ? multiplier(aGuess, PRICES[2]) : multiplier(Math.round(PRICES[i] * f[i]), PRICES[i])));
    expect(last!.results!.score).toBeCloseTo(dailyScore(mults), 6);
    const slot3 = last!.results!.perCar.find((c) => c.position === 3)!;
    expect(slot3.multiplier).toBe(multiplier(aGuess, PRICES[2]));
    expect(slot3.guess).toBe(aGuess);
    expect(slot3.price).toBe(PRICES[2]);
    s = await getPastDayState(db, me, date, 'regular', now);
    if (s?.status !== 'live') throw new Error('not live');
    expect(s.results!.score).toBeCloseTo(dailyScore(mults), 6);
  });

  it('partly played day', async () => {
    const ids = await seedDay(db, date, PRICES);
    const finisher = randomUUID();
    await onDay(finisher, ids, 1.2);
    const me = randomUUID();
    await onDay(me, ids, 1.1, [0, 1]);
    let s = await getPastDayState(db, me, date, 'regular', now);
    if (s?.status !== 'live') throw new Error('not live');
    expect(s.reveals).toHaveLength(2);
    expect(s.results).toBeNull();
    let last;
    const factors = [0, 0, 1.3, 0.9, 1.5];
    for (const i of [2, 3, 4]) last = expectOk(await submitLateGuess(db, me, ids[i], Math.round(PRICES[i] * factors[i]), now));
    const mults = [
      multiplier(Math.round(PRICES[0] * 1.1), PRICES[0]), multiplier(Math.round(PRICES[1] * 1.1), PRICES[1]),
      ...[2, 3, 4].map((i) => multiplier(Math.round(PRICES[i] * factors[i]), PRICES[i])),
    ];
    expect(last!.results).not.toBeNull();
    expect(last!.results!.score).toBeCloseTo(dailyScore(mults), 6);
    expect(last!.results!.perCar).toHaveLength(5);
    for (const c of last!.results!.perCar) expect(c.price).toBeGreaterThan(0);
    expect(last!.results!.players).toBe(2);
    s = await getPastDayState(db, me, date, 'regular', now);
    if (s?.status !== 'live') throw new Error('not live');
    expect(s.results!.score).toBeCloseTo(dailyScore(mults), 6);
    expect(s.reveals).toHaveLength(5);
  });

  it('finished on the day shows the stored result', async () => {
    const ids = await seedDay(db, date, PRICES);
    const me = randomUUID();
    await onDay(me, ids, 1.2);
    const s = await getPastDayState(db, me, date, 'regular', now);
    if (s?.status !== 'live') throw new Error('not live');
    expect(s.results).toEqual(await getDayResults(db, me, date));
    expect(s.results).not.toBeNull();
    expect(s.resultsOnDay).toBe(true);
    for (const id of ids) expect(await submitLateGuess(db, me, id, 1000, now)).toEqual({ ok: false, error: 'not_found' });
  });

  it('a day finished late is not flagged as on the day', async () => {
    const ids = await seedDay(db, date, PRICES);
    const me = randomUUID();
    await onDay(me, ids, 1.1, [0, 1]);
    let s = await getPastDayState(db, me, date, 'regular', now);
    if (s?.status !== 'live') throw new Error('not live');
    expect(s.resultsOnDay).toBe(false); // nothing finished yet
    for (const i of [2, 3, 4]) expectOk(await submitLateGuess(db, me, ids[i], PRICES[i], now));
    s = await getPastDayState(db, me, date, 'regular', now);
    if (s?.status !== 'live') throw new Error('not live');
    expect(s.results).not.toBeNull();
    expect(s.resultsOnDay).toBe(false); // partly on time, finished late
  });

  it('nobody played that day', async () => {
    const ids = await seedDay(db, date, PRICES);
    const me = randomUUID();
    let last;
    for (let i = 0; i < 5; i++) last = expectOk(await submitLateGuess(db, me, ids[i], PRICES[i], now));
    expect(last!.results!.rank).toBeNull();
    expect(last!.results!.players).toBe(1);
  });

  it('invalid guess', async () => {
    const ids = await seedDay(db, date, PRICES);
    const me = randomUUID();
    expect(await submitLateGuess(db, me, ids[0], 0, now)).toEqual({ ok: false, error: 'invalid_guess' });
    expect(await submitLateGuess(db, me, ids[0], MAX_GUESS + 1, now)).toEqual({ ok: false, error: 'invalid_guess' });
    expect(await submitLateGuess(db, me, 'nope', 1000, now)).toEqual({ ok: false, error: 'not_found' });
    const { data } = await db.from('cars').insert({ ...(await db.from('cars').select('*').eq('id', ids[0]).single()).data!, id: undefined, status: 'draft', play_date: null, position: null }).select('id').single();
    expect(await submitLateGuess(db, me, data!.id, 1000, now)).toEqual({ ok: false, error: 'not_found' });
  });
});

describe('getArchiveShelf', () => {
  it('newest first, only live days, window only', async () => {
    await seedDay(db, '2026-12-11', PRICES);
    await seedDay(db, '2026-12-09', PRICES);
    await seedDay(db, '2026-11-11', PRICES);
    await seedDay(db, '2026-12-10', PRICES.slice(0, 4));
    const shelf = await getArchiveShelf(db, randomUUID(), now);
    expect(shelf.map((d) => d.date)).toEqual(['2026-12-11', '2026-12-09']);
    for (const d of shelf) {
      expect(d.regular).toEqual({ status: 'open' });
      expect(d.zor).toBeNull();
    }
  });

  it('zor set appears beside regular', async () => {
    await seedDay(db, '2026-12-11', PRICES);
    await seedDay(db, '2026-12-11', PRICES, { mode: 'zor' });
    const shelf = await getArchiveShelf(db, randomUUID(), now);
    expect(shelf).toEqual([{ date: '2026-12-11', regular: { status: 'open' }, zor: { status: 'open' } }]);
  });

  it('progress and finished', async () => {
    const ids = await seedDay(db, date, PRICES);
    const me = randomUUID();
    await onDay(me, ids, 1.1, [0, 1]);
    expect((await getArchiveShelf(db, me, now))[0].regular).toEqual({ status: 'progress', done: 2, total: 5 });
    for (const i of [2, 3, 4]) expectOk(await submitLateGuess(db, me, ids[i], Math.round(PRICES[i] * 1.3), now));
    const mults = [0, 1].map((i) => multiplier(Math.round(PRICES[i] * 1.1), PRICES[i]))
      .concat([2, 3, 4].map((i) => multiplier(Math.round(PRICES[i] * 1.3), PRICES[i])));
    const set = (await getArchiveShelf(db, me, now))[0].regular;
    if (set?.status !== 'finished') throw new Error('not finished');
    expect(set.score).toBeCloseTo(dailyScore(mults), 6);
  });

  it('shelf counts 4', async () => {
    const ids = await seedDay(db, date, PRICES);
    await db.from('cars').update({ status: 'pulled' }).eq('id', ids[1]);
    const me = randomUUID();
    await onDay(me, ids, 1.1, [0]);
    expect((await getArchiveShelf(db, me, now))[0].regular).toEqual({ status: 'progress', done: 1, total: 4 });
  });

  it('shelf has no titles or prices', async () => {
    const ids = await seedDay(db, date, PRICES);
    const me = randomUUID();
    await onDay(me, ids, 1.1, [0]);
    const json = JSON.stringify(await getArchiveShelf(db, me, now));
    expect(json).not.toContain('Araç');
    for (const price of PRICES) expect(json).not.toContain(String(price));
  });
});
