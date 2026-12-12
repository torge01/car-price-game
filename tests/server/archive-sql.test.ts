// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { dailyScore, multiplier } from '@/lib/scoring';
import { resetDb, seedDay, testDb } from '../helpers/db';

const db = testDb();
const d = '2026-12-10';
const PRICES = [1_650_000, 800_000, 950_000, 1_200_000, 2_000_000];

type Row = { player_id: string; car_id: string; guess: number; multiplier: number };
const row = (player: string, carId: string, guess: number, price: number): Row => ({
  player_id: player, car_id: carId, guess, multiplier: multiplier(guess, price),
});
/** Guess = price * factor (rounded), for a given player on given cars. */
const rowsFor = (player: string, ids: string[], prices: number[], factor: number): Row[] =>
  ids.map((id, i) => row(player, id, Math.round(prices[i] * factor), prices[i]));

async function ins(table: 'guesses' | 'late_guesses', rows: Row[]): Promise<void> {
  const { error } = await db.from(table).insert(rows);
  if (error) throw error;
}

type ArchiveStats = { score: number | null; players: number; worse: number; bins: number[] };
type LateCarStats = { total: number; others: number; others_worse: number; bins: number[]; guesses: number[] };

async function dayStats(player: string, mode: 'regular' | 'zor' = 'regular') {
  const { data, error } = await db.rpc('day_score_stats', { d, p_player: player, p_mode: mode }).single();
  if (error) throw error;
  return data;
}
async function archiveStats(player: string, mode?: 'regular' | 'zor'): Promise<ArchiveStats> {
  const { data, error } = await db
    .rpc('archive_day_score_stats', { d, p_player: player, ...(mode ? { p_mode: mode } : {}) })
    .single();
  if (error) throw error;
  return data as ArchiveStats;
}
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

beforeEach(async () => {
  await resetDb(db);
});

describe('late guesses and archive comparisons', () => {
  it('late guesses never change on-day stats', async () => {
    const ids = await seedDay(db, d, PRICES);
    const p1 = randomUUID(), p2 = randomUUID(), p3 = randomUUID();
    await ins('guesses', rowsFor(p1, ids, PRICES, 1.1));
    await ins('guesses', rowsFor(p2, ids, PRICES, 1.5));
    const before = await dayStats(p1);
    const carBefore = (await db.rpc('car_guess_stats', { p_car: ids[0], p_player: p1 }).single()).data;
    await ins('late_guesses', rowsFor(p3, ids, PRICES, 1.3));
    expect(await dayStats(p1)).toEqual(before);
    expect((await db.rpc('car_guess_stats', { p_car: ids[0], p_player: p1 }).single()).data).toEqual(carBefore);
    const { data } = await db.rpc('day_scores', { d });
    expect(data).toHaveLength(2);
  });

  it('late_car_guess_stats ranks my late guess among the on-day guesses', async () => {
    const ids = await seedDay(db, d, PRICES);
    const me = randomUUID();
    for (const f of [1.05, 1.4, 2.2]) await ins('guesses', [row(randomUUID(), ids[0], Math.round(PRICES[0] * f), PRICES[0])]);
    await ins('late_guesses', [row(me, ids[0], Math.round(PRICES[0] * 1.2), PRICES[0])]);
    const { data: raw, error } = await db.rpc('late_car_guess_stats', { p_car: ids[0], p_player: me }).single();
    expect(error).toBeNull();
    const data = raw as LateCarStats;
    expect(data.total).toBe(4);
    expect(data.others).toBe(3);
    expect(data.others_worse).toBe(2);
    expect(sum(data.bins)).toBe(4);
    expect(data.guesses).toHaveLength(4);
  });

  it('late_car_guess_stats has no row without a late guess', async () => {
    const ids = await seedDay(db, d, PRICES);
    const me = randomUUID();
    await ins('guesses', [row(me, ids[0], PRICES[0], PRICES[0])]);
    const { data, error } = await db.rpc('late_car_guess_stats', { p_car: ids[0], p_player: me }).maybeSingle();
    expect(error).toBeNull();
    expect(data).toBeNull();
  });

  it('archive_day_score_stats combines on-day and late per slot', async () => {
    const ids = await seedDay(db, d, PRICES);
    const me = randomUUID();
    const mults: number[] = [];
    const f = [1.2, 1.3, 1.5, 1.1, 1.7];
    const mine = ids.map((id, i) => {
      const r = row(me, id, Math.round(PRICES[i] * f[i]), PRICES[i]);
      mults.push(r.multiplier);
      return r;
    });
    await ins('guesses', mine.slice(0, 2));
    await ins('late_guesses', mine.slice(2));
    await ins('guesses', rowsFor(randomUUID(), ids, PRICES, 1.01)); // better
    await ins('guesses', rowsFor(randomUUID(), ids, PRICES, 2.5)); // worse
    const s = await archiveStats(me);
    expect(Math.abs(s.score! - dailyScore(mults))).toBeLessThan(1e-9);
    expect(s.players).toBe(3);
    expect(s.worse).toBe(1);
    expect(sum(s.bins)).toBe(3);
  });

  it('archive_day_score_stats: null score while a slot is missing', async () => {
    const ids = await seedDay(db, d, PRICES);
    const me = randomUUID();
    await ins('guesses', rowsFor(me, ids.slice(0, 2), PRICES.slice(0, 2), 1.2));
    await ins('late_guesses', rowsFor(me, ids.slice(2, 4), PRICES.slice(2, 4), 1.2));
    await ins('guesses', rowsFor(randomUUID(), ids, PRICES, 1.4));
    const s = await archiveStats(me);
    expect(s.score).toBeNull();
    expect(s.players).toBe(1);
  });

  it('archive_day_score_stats: nobody finished on the day', async () => {
    const ids = await seedDay(db, d, PRICES);
    const me = randomUUID();
    await ins('late_guesses', rowsFor(me, ids, PRICES, 1.3));
    const s = await archiveStats(me);
    expect(s.score).not.toBeNull();
    expect(s.players).toBe(1);
    expect(s.worse).toBe(0);
    expect(sum(s.bins)).toBe(1);
  });

  it('archive_day_score_stats keeps an on-day guess on a pulled car for its slot', async () => {
    const ids = await seedDay(db, d, PRICES, { status: ['approved', 'approved', 'pulled', 'approved', 'approved'] });
    const { data: src, error: e1 } = await db.from('cars').select('*').eq('id', ids[2]).single();
    expect(e1).toBeNull();
    const { id: _id, ...rest } = src!;
    void _id;
    const { data: repl, error: e2 } = await db
      .from('cars').insert({ ...rest, status: 'approved', price: 700_000 }).select('id').single();
    expect(e2).toBeNull();
    const me = randomUUID();
    const pulledRow = row(me, ids[2], Math.round(PRICES[2] * 1.9), PRICES[2]);
    const others = [0, 1, 3, 4].map((i) => row(me, ids[i], Math.round(PRICES[i] * 1.2), PRICES[i]));
    await ins('guesses', [pulledRow]);
    await ins('late_guesses', others);
    void repl;
    const s = await archiveStats(me);
    const mults = [others[0].multiplier, others[1].multiplier, pulledRow.multiplier, others[2].multiplier, others[3].multiplier];
    expect(Math.abs(s.score! - dailyScore(mults))).toBeLessThan(1e-9);
  });

  it('archive_day_score_stats per set', async () => {
    const ids = await seedDay(db, d, PRICES);
    const zids = await seedDay(db, d, PRICES, { mode: 'zor' });
    const me = randomUUID();
    await ins('late_guesses', rowsFor(me, ids, PRICES, 1.3));
    const before = await archiveStats(me);
    await ins('late_guesses', rowsFor(me, zids, PRICES, 2.0));
    expect(await archiveStats(me)).toEqual(before);
    const z = await archiveStats(me, 'zor');
    expect(Math.abs(z.score! - dailyScore(PRICES.map((p) => multiplier(Math.round(p * 2.0), p))))).toBeLessThan(1e-9);
    expect(z.players).toBe(1);
  });

  it('price lock counts late guesses', async () => {
    const ids = await seedDay(db, d, PRICES);
    await ins('late_guesses', [row(randomUUID(), ids[0], PRICES[0], PRICES[0])]);
    const { error } = await db.from('cars').update({ price: 1 }).eq('id', ids[0]);
    expect(error?.message).toContain('price_locked');
  });
});
