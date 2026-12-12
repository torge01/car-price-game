// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { getDayResults, getTodayState, isSetLive, submitGuess } from '@/server/game';
import { dailyScore, multiplier } from '@/lib/scoring';
import { MAX_GUESS, MIN_GUESS } from '@/lib/format';
import { binCounts, buildGuessHistogram, SCORE_BINS, scorePosition } from '@/lib/histogram';
import { resetDb, seedDay, testDb } from '../helpers/db';
import { fingerprint } from '@/server/mosaic/names';
import { loadMosaicDay } from '@/server/mosaic/build';

const db = testDb();
const now = new Date('2026-12-07T09:00:00Z');
const date = '2026-12-07';
const PRICES = [1_650_000, 800_000, 950_000, 1_200_000, 2_000_000];

function expectOk<T extends { ok: boolean }>(r: T): Extract<T, { ok: true }> {
  expect(r.ok).toBe(true);
  return r as Extract<T, { ok: true }>;
}

/** Deterministic PRNG (mulberry32) so test data is reproducible. */
function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Log-uniform integer guess within answer / spread .. answer * spread (at least 1). */
function randomGuess(r: () => number, answer: number, spread: number): number {
  return Math.max(1, Math.round(answer * spread ** (2 * r() - 1)));
}

type GuessInsert = { player_id: string; car_id: string; guess: number; multiplier: number };
const guessRow = (player: string, carId: string, guess: number, price: number): GuessInsert => ({
  player_id: player, car_id: carId, guess, multiplier: multiplier(guess, price),
});

/** One batched insert (one API call). */
async function insertGuesses(rows: GuessInsert[]): Promise<void> {
  const { error } = await db.from('guesses').insert(rows);
  if (error) throw error;
}

beforeEach(async () => {
  await resetDb(db);
});

describe('getTodayState', () => {
  it('is not_live when the date has only 4 cars', async () => {
    await seedDay(db, date, PRICES.slice(0, 4));
    expect(await getTodayState(db, randomUUID(), now)).toEqual({ status: 'not_live', date, mode: 'regular' });
  });

  it('is not_live when a day has no cars at all', async () => {
    expect(await getTodayState(db, randomUUID(), now)).toEqual({ status: 'not_live', date, mode: 'regular' });
  });

  it('lists 5 cars in position order and never leaks prices for unguessed cars', async () => {
    const ids = await seedDay(db, date, PRICES);
    const state = await getTodayState(db, randomUUID(), now);
    expect(state.status).toBe('live');
    if (state.status !== 'live') return;
    expect(state.cars.map((c) => c.id)).toEqual(ids);
    expect(state.cars.map((c) => c.position)).toEqual([1, 2, 3, 4, 5]);
    for (const car of state.cars) expect(car).not.toHaveProperty('description');
    expect(state.cars[0].photos[0]).toMatch(/^https?:\/\/.*\/photos\/test\/car1\.webp$/);
    const fp = fingerprint((await loadMosaicDay(db, date)).cars);
    expect(state.mosaic).toEqual({
      base: expect.stringMatching(new RegExp(`/photos/mosaic/${date}/${fp}$`)),
      start: state.cars[0].photos[0],
    });
    const json = JSON.stringify(state);
    expect(json).not.toContain('"price"');
    for (const p of PRICES) expect(json).not.toContain(String(p));
  });

  it('reads cars saved before the new detail fields existed, with those fields as null', async () => {
    await seedDay(db, date, PRICES);
    const state = await getTodayState(db, randomUUID(), now);
    if (state.status !== 'live') throw new Error('not live');
    if (state.mode !== 'regular') throw new Error('regular');
    const s = state.cars[0].specs;
    expect(s.year).toBe(2018);
    expect(s.heavyDamage).toBeNull();
    expect(s.make).toBeNull();
    expect(s.engineSize).toBeNull();
  });

  it('counts pulled cars toward being live but only lists approved ones', async () => {
    await seedDay(db, date, PRICES, { status: ['approved', 'approved', 'pulled', 'approved', 'approved'] });
    const state = await getTodayState(db, randomUUID(), now);
    expect(state.status === 'live' && state.cars.map((c) => c.position)).toEqual([1, 2, 4, 5]);
  });

  it('does not count draft cars toward being live', async () => {
    await seedDay(db, date, PRICES);
    await db.from('cars').update({ status: 'draft' }).eq('position', 5);
    expect((await getTodayState(db, randomUUID(), now)).status).toBe('not_live');
  });
});

describe('submitGuess', () => {
  it('reveals the price and multiplier, and the state then includes the reveal', async () => {
    const [c1] = await seedDay(db, date, PRICES);
    const p = randomUUID();
    const r = expectOk(await submitGuess(db, p, c1, 1_400_000, now));
    expect(r.reveal.price).toBe(1_650_000);
    expect(r.reveal.multiplier).toBeCloseTo(1.1786, 3);
    expect(r.reveal.guess).toBe(1_400_000);
    expect(r.reveal.histogram.total).toBe(1);
    expect(r.results).toBeNull();
    const state = await getTodayState(db, p, now);
    expect(state.status === 'live' && state.reveals).toEqual([r.reveal]);
  });

  it('does not leak the price of cars the player has not guessed, even after guessing others', async () => {
    const [c1] = await seedDay(db, date, PRICES);
    const p = randomUUID();
    await submitGuess(db, p, c1, 1_400_000, now);
    const state = await getTodayState(db, p, now);
    if (state.status !== 'live') throw new Error('not live');
    const json = JSON.stringify(state.cars);
    expect(json).not.toContain('"price"');
    for (const price of PRICES) expect(json).not.toContain(String(price));
  });

  it('rank counts other players at least as close as you', async () => {
    const [c1] = await seedDay(db, date, PRICES);
    // vs 1_650_000: better (x1.05), equal (same guess as the player), worse (x1.5)
    for (const g of [1_650_000 * 1.05, 1_400_000, 1_650_000 * 1.5]) {
      expectOk(await submitGuess(db, randomUUID(), c1, Math.round(g), now));
    }
    const r = expectOk(await submitGuess(db, randomUUID(), c1, 1_400_000, now));
    expect(r.reveal.rank).toBe(3);
    expect(r.reveal.histogram.total).toBe(4);
  });

  it('rank is null for the first player', async () => {
    const [c1] = await seedDay(db, date, PRICES);
    const r = expectOk(await submitGuess(db, randomUUID(), c1, 1_400_000, now));
    expect(r.reveal.rank).toBeNull();
  });

  it('is idempotent: a second guess returns the first reveal and stores one row', async () => {
    const [c1] = await seedDay(db, date, PRICES);
    const p = randomUUID();
    const first = expectOk(await submitGuess(db, p, c1, 1_400_000, now));
    const second = expectOk(await submitGuess(db, p, c1, 900_000, now));
    expect(second.reveal).toEqual(first.reveal);
    const { data } = await db.from('guesses').select('guess').eq('car_id', c1).eq('player_id', p);
    expect(data).toHaveLength(1);
    expect(Number(data![0].guess)).toBe(1_400_000);
  });

  it('rejects guesses once the day is over', async () => {
    const [c1] = await seedDay(db, date, PRICES);
    const late = new Date('2026-12-07T21:00:00Z'); // 00:00 on the 8th in Istanbul
    expect(await submitGuess(db, randomUUID(), c1, 1_400_000, late)).toEqual({ ok: false, error: 'day_over' });
  });

  it('returns not_found for unknown, malformed or pulled cars', async () => {
    const ids = await seedDay(db, date, PRICES, { status: ['pulled', 'approved', 'approved', 'approved', 'approved'] });
    expect(await submitGuess(db, randomUUID(), randomUUID(), 1_000_000, now)).toEqual({ ok: false, error: 'not_found' });
    expect(await submitGuess(db, randomUUID(), 'not-a-uuid', 1_000_000, now)).toEqual({ ok: false, error: 'not_found' });
    expect(await submitGuess(db, randomUUID(), ids[0], 1_000_000, now)).toEqual({ ok: false, error: 'not_found' });
  });

  it('rejects out-of-range or non-integer guesses', async () => {
    const [c1] = await seedDay(db, date, PRICES);
    const p = randomUUID();
    for (const g of [0, -5, MAX_GUESS + 1, NaN, 1234.5]) {
      expect(await submitGuess(db, p, c1, g, now)).toEqual({ ok: false, error: 'invalid_guess' });
    }
    const { data } = await db.from('guesses').select('*');
    expect(data).toHaveLength(0);
  });
});

describe('day results', () => {
  it('after guessing all 5: score, players (finished only), rank and per-car guess/price', async () => {
    const ids = await seedDay(db, date, PRICES);
    const a = randomUUID(), b = randomUUID(), c = randomUUID();
    // B finishes with a poor score (guesses 3x too high), C only half-finishes.
    for (let i = 0; i < 5; i++) await submitGuess(db, b, ids[i], PRICES[i] * 3, now);
    await submitGuess(db, c, ids[0], 1_000_000, now);

    const guesses = [1_400_000, 900_000, 950_000, 1_000_000, 2_500_000];
    let last;
    for (let i = 0; i < 5; i++) {
      last = expectOk(await submitGuess(db, a, ids[i], guesses[i], now));
      if (i < 4) expect(last.results).toBeNull();
    }
    const mults = guesses.map((g, i) => multiplier(g, PRICES[i]));
    const res = last!.results!;
    expect(res).not.toBeNull();
    expect(res.score).toBeCloseTo(dailyScore(mults), 6);
    expect(res.players).toBe(2); // A and B; C unfinished
    expect(res.rank).toBe(1); // B (x3) is worse than A: players 2 - worse 1
    expect(res.perCar.map((p) => p.guess)).toEqual(guesses);
    expect(res.perCar.map((p) => p.price)).toEqual(PRICES);
    expect(res.perCar.map((p) => p.position)).toEqual([1, 2, 3, 4, 5]);
    expect(res.perCar[0].multiplier).toBeCloseTo(mults[0], 6);
    expect(res.histogram.bins.reduce((s, n) => s + n, 0)).toBe(2);

    const state = await getTodayState(db, a, now);
    expect(state.status === 'live' && state.results).toEqual(res);
    expect(await getDayResults(db, a, date)).toEqual(res);
  });

  it('getDayResults is null for an unfinished player', async () => {
    const [c1] = await seedDay(db, date, PRICES);
    const p = randomUUID();
    await submitGuess(db, p, c1, 1_000_000, now);
    expect(await getDayResults(db, p, date)).toBeNull();
  });

  it('rank is null when nobody else finished', async () => {
    const ids = await seedDay(db, date, PRICES);
    const a = randomUUID();
    let last;
    for (let i = 0; i < 5; i++) last = expectOk(await submitGuess(db, a, ids[i], PRICES[i], now));
    expect(last!.results!.rank).toBeNull();
    expect(last!.results!.players).toBe(1);
  });

  it('pulling a car recalculates scores over the remaining cars', async () => {
    const ids = await seedDay(db, date, PRICES);
    const a = randomUUID(), b = randomUUID();
    const gA = [1_000_000, 700_000, 1_500_000, 1_300_000, 1_800_000];
    const gB = [2_000_000, 400_000, 1_000_000, 1_000_000, 2_500_000];
    for (let i = 0; i < 3; i++) await submitGuess(db, a, ids[i], gA[i], now);
    for (let i = 0; i < 5; i++) await submitGuess(db, b, ids[i], gB[i], now);

    await db.from('cars').update({ status: 'pulled' }).eq('id', ids[2]);

    const state = await getTodayState(db, a, now);
    if (state.status !== 'live') throw new Error('not live');
    expect(state.cars.map((c) => c.id)).toEqual([ids[0], ids[1], ids[3], ids[4]]);
    expect(state.reveals.map((r) => r.carId)).toEqual([ids[0], ids[1]]);
    expect(state.results).toBeNull();

    expectOk(await submitGuess(db, a, ids[3], gA[3], now));
    const last = expectOk(await submitGuess(db, a, ids[4], gA[4], now));
    const keep = [0, 1, 3, 4];
    expect(last.results!.score).toBeCloseTo(dailyScore(keep.map((i) => multiplier(gA[i], PRICES[i]))), 6);
    expect(last.results!.perCar).toHaveLength(4);
    expect(last.results!.players).toBe(2);
    const bRes = await getDayResults(db, b, date);
    expect(bRes!.score).toBeCloseTo(dailyScore(keep.map((i) => multiplier(gB[i], PRICES[i]))), 6);
  });
});

describe('SQL aggregates match the TS histogram maths', () => {
  it('car_guess_stats bins/total/counts equal buildGuessHistogram for edge and extreme guesses', async () => {
    const prices = [1_000_000, 1_650_000, 777_777, 950_000, 2_000_000];
    const ids = await seedDay(db, date, prices);
    const r = rng(42);
    for (const [i, a] of [[0, 1_000_000], [1, 1_650_000]] as const) {
      const guesses = [
        a, a - 1, a + 1, a / 10, a / 10 - 1, a / 10 + 1, a * 10, a * 10 - 1, a * 10 + 1,
        MIN_GUESS, MAX_GUESS, 1, Math.round(a / 1000), a * 1000,
        // bin edges: position k/40 <=> guess = a * 3^(k/20 - 1)
        ...Array.from({ length: 41 }, (_, k) => Math.round(a * 3 ** (k / 20 - 1))).flatMap((g) => [g - 1, g, g + 1]),
        ...Array.from({ length: 150 }, () => randomGuess(r, a, 30)),
      ].map(Math.round);
      const players = guesses.map(() => randomUUID());
      await insertGuesses(guesses.map((g, j) => guessRow(players[j], ids[i], g, a)));

      for (const j of [0, 3, 6, 9, 20]) {
        const { data, error } = await db.rpc('car_guess_stats', { p_car: ids[i], p_player: players[j] }).single();
        if (error) throw error;
        const row = data as { bins: number[]; total: number; others: number; others_worse: number; guesses: number[] | null };
        const mine = multiplier(guesses[j], a);
        expect(row.bins).toEqual(buildGuessHistogram(guesses, a, guesses[j]).bins);
        expect(row.total).toBe(guesses.length);
        expect(row.others).toBe(guesses.length - 1);
        expect(row.others_worse).toBe(guesses.filter((g, k) => k !== j && multiplier(g, a) > mine).length);
        expect(row.guesses).toBeNull();
      }
    }

    // Fewer than 20 guesses: raw values come back, so the reveal's dots equal the TS ones.
    const small = [77_778, 7_777_770, 777_777, 1_000, 9_000_000, 500_000, 800_000];
    const smallPlayers = small.map(() => randomUUID());
    await insertGuesses(small.map((g, j) => guessRow(smallPlayers[j], ids[2], g, 777_777)));
    const reveal = expectOk(await submitGuess(db, smallPlayers[0], ids[2], 123_456, now)).reveal; // retry: stored guess wins
    const expected = buildGuessHistogram(small, 777_777, small[0]);
    expect(reveal.histogram.bins).toEqual(expected.bins);
    expect(reveal.histogram.total).toBe(7);
    expect(reveal.histogram.youPos).toBe(expected.youPos);
    expect(reveal.histogram.dots).toEqual([...expected.dots!].sort((x, y) => x - y));
  });

  it('day_score_stats bins/players/worse equal binCounts over day_scores', async () => {
    const ids = await seedDay(db, date, PRICES);
    const r = rng(7);
    const players = Array.from({ length: 80 }, () => randomUUID());
    const rows: GuessInsert[] = [];
    players.forEach((p, k) => {
      ids.forEach((id, i) => {
        const a = PRICES[i];
        // a few fixed extremes: perfect, exactly x6, x10 and x20 (all clamp to the right end of the x1..x3 axis), then random spreads
        const g = k === 0 ? a : k === 1 ? a * 6 : k === 2 ? a * 10 : k === 3 ? Math.round(a / 20) : randomGuess(r, a, 1 + r() * 12);
        rows.push(guessRow(p, id, g, a));
      });
    });
    const unfinished = randomUUID();
    rows.push(guessRow(unfinished, ids[0], 1_000_000, PRICES[0]));
    await insertGuesses(rows);

    const scoresRes = await db.rpc('day_scores', { d: date });
    if (scoresRes.error) throw scoresRes.error;
    const scores = scoresRes.data as { player_id: string; score: number }[];
    expect(scores).toHaveLength(80);
    const expectedBins = binCounts(scores.map((s) => scorePosition(s.score)), SCORE_BINS);
    expect(expectedBins[0]).toBeGreaterThan(0);
    expect(expectedBins[SCORE_BINS - 1]).toBeGreaterThan(0);

    for (const p of [players[0], players[1], players[2], players[10], players[50]]) {
      const { data, error } = await db.rpc('day_score_stats', { d: date, p_player: p }).single();
      if (error) throw error;
      const row = data as { score: number; players: number; worse: number; bins: number[] };
      const mine = scores.find((s) => s.player_id === p)!.score;
      expect(row.bins).toEqual(expectedBins);
      expect(row.players).toBe(80);
      expect(row.score).toBe(mine);
      expect(row.worse).toBe(scores.filter((s) => s.player_id !== p && s.score > mine).length);
    }
    const { data } = await db.rpc('day_score_stats', { d: date, p_player: unfinished }).single();
    expect((data as { score: number | null }).score).toBeNull();
    expect(await getDayResults(db, unfinished, date)).toBeNull();
  });
});

describe('scale: more rows than the API returns per request (max_rows = 1000)', () => {
  it('reveal counts all 1,051 guesses for a car', async () => {
    const [c1] = await seedDay(db, date, PRICES);
    const a = PRICES[0];
    const r = rng(1);
    const guesses = Array.from({ length: 1050 }, () => randomGuess(r, a, 15));
    await insertGuesses(guesses.map((g) => guessRow(randomUUID(), c1, g, a)));

    const res = expectOk(await submitGuess(db, randomUUID(), c1, 1_400_000, now));
    const h = res.reveal.histogram;
    expect(h.total).toBe(1051);
    expect(h.bins.reduce((s, n) => s + n, 0)).toBe(1051);
    expect(h.dots).toBeNull();
    expect(h.bins).toEqual(buildGuessHistogram([...guesses, 1_400_000], a, 1_400_000).bins);
    const mine = multiplier(1_400_000, a);
    expect(res.reveal.rank).toBe(guesses.filter((g) => multiplier(g, a) <= mine).length + 1);
  });

  it('day results count all 1,051 finished players for a late finisher', async () => {
    const ids = await seedDay(db, date, PRICES);
    const r = rng(2);
    const scores: number[] = [];
    const batch: GuessInsert[] = [];
    for (let p = 0; p < 1050; p++) {
      const player = randomUUID();
      const rows = ids.map((id, i) => guessRow(player, id, randomGuess(r, PRICES[i], 4), PRICES[i]));
      scores.push(dailyScore(rows.map((x) => x.multiplier)));
      batch.push(...rows);
    }
    await insertGuesses(batch); // 5,250 rows in one API call

    const me = randomUUID();
    const myGuesses = [1_400_000, 900_000, 950_000, 1_000_000, 2_500_000];
    let last;
    for (let i = 0; i < 5; i++) last = expectOk(await submitGuess(db, me, ids[i], myGuesses[i], now));
    const res = last!.results;
    expect(res).not.toBeNull();
    const myScore = dailyScore(myGuesses.map((g, i) => multiplier(g, PRICES[i])));
    expect(res!.score).toBeCloseTo(myScore, 9);
    expect(res!.players).toBe(1051);
    expect(res!.histogram.bins.reduce((s, n) => s + n, 0)).toBe(1051);
    expect(res!.histogram.bins).toEqual(binCounts([...scores, myScore].map(scorePosition), SCORE_BINS));
    expect(res!.rank).toBe(scores.filter((s) => s <= myScore).length + 1);

    const state = await getTodayState(db, me, now);
    expect(state.status === 'live' && state.results).toEqual(res);
  });
});

describe('a removed car that was replaced', () => {
  const NEW_PRICE = 3_000_000;
  async function pull(id: string) {
    const { error } = await db.from('cars').update({ status: 'pulled' }).eq('id', id);
    if (error) throw error;
  }
  async function replace(position: number): Promise<string> {
    const { data, error } = await db.from('cars').insert({
      status: 'approved', play_date: date, position, title: 'Yeni Araç', price: NEW_PRICE,
      specs: {}, photos: [{ path: 'test/new.webp', width: 1280, height: 960 }],
    }).select('id').single();
    if (error) throw error;
    return data!.id as string;
  }
  const dayScoreCount = async () => {
    const { data, error } = await db.rpc('day_scores', { d: date });
    if (error) throw error;
    return (data as unknown[]).length;
  };

  it('keeps an earlier player finished: they see the car they guessed, and stay in the comparison', async () => {
    const ids = await seedDay(db, date, PRICES);
    const early = randomUUID(), late = randomUUID();
    for (let i = 0; i < 5; i++) await submitGuess(db, early, ids[i], PRICES[i], now);
    for (let i = 0; i < 4; i++) await submitGuess(db, late, ids[i], PRICES[i] * 2, now);
    await pull(ids[4]);
    const repl = await replace(5);

    const e = await getTodayState(db, early, now);
    if (e.status !== 'live') throw new Error('live');
    expect(e.cars.map((c) => c.id)).toEqual(ids);
    expect(e.reveals).toHaveLength(5);
    expect(e.results).not.toBeNull();
    expect(e.results!.perCar[4]).toMatchObject({ position: 5, title: 'Test Araç 5', price: PRICES[4], guess: PRICES[4] });

    const l = await getTodayState(db, late, now);
    if (l.status !== 'live') throw new Error('live');
    expect(l.cars.map((c) => c.id)).toEqual([...ids.slice(0, 4), repl]);
    expect(l.results).toBeNull();

    const done = expectOk(await submitGuess(db, late, repl, NEW_PRICE, now));
    expect(done.results).not.toBeNull();
    expect(done.results!.players).toBe(2);
    expect(done.results!.rank).toBe(2); // early guessed every price exactly
    expect(done.results!.perCar[4]).toMatchObject({ title: 'Yeni Araç', price: NEW_PRICE });
    expect(await dayScoreCount()).toBe(2);
  });

  it('refuses a second guess on the replacement from someone who guessed the removed car', async () => {
    const ids = await seedDay(db, date, PRICES);
    const early = randomUUID();
    for (let i = 0; i < 5; i++) await submitGuess(db, early, ids[i], PRICES[i], now);
    await pull(ids[4]);
    const repl = await replace(5);
    expect(await submitGuess(db, early, repl, 1_000_000, now)).toEqual({ ok: false, error: 'not_found' });
    const { count } = await db.from('guesses').select('car_id', { count: 'exact', head: true }).eq('player_id', early).eq('car_id', repl);
    expect(count).toBe(0);
  });

  it('counts the current car when a player has guesses on both', async () => {
    const ids = await seedDay(db, date, PRICES);
    await pull(ids[4]);
    const repl = await replace(5);
    const both = randomUUID();
    await insertGuesses([
      ...ids.slice(0, 4).map((id, i) => guessRow(both, id, PRICES[i], PRICES[i])),
      guessRow(both, ids[4], PRICES[4], PRICES[4]),
      guessRow(both, repl, NEW_PRICE * 2, NEW_PRICE),
    ]);
    const s = await getTodayState(db, both, now);
    if (s.status !== 'live') throw new Error('live');
    expect(s.cars[4].id).toBe(repl);
    expect(s.results!.score).toBeCloseTo(dailyScore([1, 1, 1, 1, 2]), 6);
  });

  it('still leaves out a removed car that was not replaced', async () => {
    const ids = await seedDay(db, date, PRICES);
    const p = randomUUID();
    for (let i = 0; i < 5; i++) await submitGuess(db, p, ids[i], i === 4 ? PRICES[i] * 2 : PRICES[i], now);
    await pull(ids[4]);
    const s = await getTodayState(db, p, now);
    if (s.status !== 'live') throw new Error('live');
    expect(s.cars.map((c) => c.id)).toEqual(ids.slice(0, 4));
    expect(s.results!.score).toBeCloseTo(1, 6);
    expect(s.results!.perCar).toHaveLength(4);
  });
});

describe('car mode (migration 0008)', () => {
  const ZOR_PRICES = [500_000, 600_000, 700_000, 800_000, 900_000];

  it('existing-style insert gets mode regular', async () => {
    const ids = await seedDay(db, date, PRICES);
    const { data, error } = await db.from('cars').select('mode').in('id', ids);
    expect(error).toBeNull();
    expect(data!.map((r) => r.mode)).toEqual(Array(5).fill('regular'));
  });

  it('rejects an unknown mode', async () => {
    const { error } = await db.from('cars').insert({ status: 'draft', mode: 'hard' });
    expect(error?.code).toBe('23514');
  });

  it('a regular and a zor car may share day and position, two of one mode may not', async () => {
    await seedDay(db, date, PRICES);
    await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const { error } = await db.from('cars').insert({ status: 'approved', play_date: date, position: 1, title: 'İkinci', price: 1 });
    expect(error?.code).toBe('23505');
    expect(error?.message).toContain('cars_slot');
  });

  it('day_scores without a mode counts regular cars only', async () => {
    const reg = await seedDay(db, date, PRICES);
    const zor = await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const a = randomUUID(), b = randomUUID();
    await insertGuesses([
      ...reg.map((id, i) => guessRow(a, id, PRICES[i], PRICES[i])),
      ...zor.map((id, i) => guessRow(b, id, ZOR_PRICES[i] * 2, ZOR_PRICES[i])),
    ]);
    const plain = await db.rpc('day_scores', { d: date });
    expect(plain.error).toBeNull();
    expect((plain.data as { player_id: string }[]).map((r) => r.player_id)).toEqual([a]);
    const z = await db.rpc('day_scores', { d: date, p_mode: 'zor' });
    expect(z.error).toBeNull();
    expect((z.data as { player_id: string }[]).map((r) => r.player_id)).toEqual([b]);
  });

  it("day_score_stats without a mode matches today's call shape", async () => {
    const reg = await seedDay(db, date, PRICES);
    const zor = await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const a = randomUUID(), b = randomUUID();
    await insertGuesses([
      ...reg.map((id, i) => guessRow(a, id, PRICES[i], PRICES[i])),
      ...zor.map((id, i) => guessRow(b, id, ZOR_PRICES[i] * 2, ZOR_PRICES[i])),
    ]);
    const plainA = await db.rpc('day_score_stats', { d: date, p_player: a }).single();
    expect(plainA.error).toBeNull();
    expect(plainA.data).toMatchObject({ players: 1 });
    expect((plainA.data as { score: number }).score).toBeCloseTo(1, 6);
    const zorB = await db.rpc('day_score_stats', { d: date, p_player: b, p_mode: 'zor' }).single();
    expect(zorB.data).toMatchObject({ players: 1 });
    expect((zorB.data as { score: number }).score).toBeCloseTo(2, 6);
    const zorA = await db.rpc('day_score_stats', { d: date, p_player: a, p_mode: 'zor' }).single();
    expect(zorA.data).toMatchObject({ score: null });
  });
});

describe('zor cars in the database (step 0)', () => {
  const ZOR_PRICES = [500_000, 600_000, 700_000, 800_000, 900_000];

  it('ignores zor cars of the same day', async () => {
    const reg = await seedDay(db, date, PRICES);
    await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const p = randomUUID();
    const s = await getTodayState(db, p, now);
    if (s.status !== 'live') throw new Error('live');
    expect(s.cars.map((c) => c.id)).toEqual(reg);
    expect(s.mosaic).not.toBeNull();
    let last = null;
    for (let i = 0; i < 5; i++) last = expectOk(await submitGuess(db, p, reg[i], PRICES[i], now));
    expect(last!.results!.perCar.map((c) => c.title)).toEqual([1, 2, 3, 4, 5].map((n) => `Test Araç ${n}`));
    expect(last!.results!.players).toBe(1);
  });

  it('stays not_live with only zor cars', async () => {
    await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    expect(await getTodayState(db, randomUUID(), now)).toEqual({ status: 'not_live', date, mode: 'regular' });
  });

  it('a pulled zor car does not lock the regular slot', async () => {
    const reg = await seedDay(db, date, PRICES);
    const zor = await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const p = randomUUID();
    await insertGuesses([guessRow(p, zor[0], ZOR_PRICES[0], ZOR_PRICES[0])]);
    const { error } = await db.from('cars').update({ status: 'pulled' }).eq('id', zor[0]);
    if (error) throw error;
    expect((await submitGuess(db, p, reg[0], PRICES[0], now)).ok).toBe(true);
  });
});

describe('zor mode', () => {
  const ZOR_PRICES = [500_000, 600_000, 700_000, 800_000, 900_000];

  it('zor state sends photos only', async () => {
    await seedDay(db, date, PRICES);
    const zor = await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const s = await getTodayState(db, randomUUID(), now, 'zor');
    if (s.status !== 'live') throw new Error('live');
    expect(s.mode).toBe('zor');
    expect(s.cars.map((c) => c.id)).toEqual(zor);
    for (const c of s.cars) expect(Object.keys(c).sort()).toEqual(['id', 'photos', 'position']);
    expect(s.mosaic).toBeNull();
    const json = JSON.stringify(s);
    for (const bad of ['Zor Araç', 'İstanbul', 'Kadıköy', ...ZOR_PRICES.map(String)]) expect(json).not.toContain(bad);
  });

  it('regular state is unchanged and says mode regular', async () => {
    const reg = await seedDay(db, date, PRICES);
    await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const s = await getTodayState(db, randomUUID(), now);
    if (s.status !== 'live') throw new Error('live');
    expect(s.mode).toBe('regular');
    expect(s.cars.map((c) => c.id)).toEqual(reg);
  });

  it('a zor guess reveals the price and the title', async () => {
    await seedDay(db, date, PRICES);
    const zor = await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const p = randomUUID();
    const r = expectOk(await submitGuess(db, p, zor[0], ZOR_PRICES[0], now));
    expect(r.reveal.title).toBe('Zor Araç 1');
    expect(r.reveal.multiplier).toBe(1);
    const s = await getTodayState(db, p, now, 'zor');
    if (s.status !== 'live') throw new Error('live');
    expect(s.reveals).toHaveLength(1);
    expect(s.reveals[0]).toMatchObject({ carId: zor[0], title: 'Zor Araç 1', price: ZOR_PRICES[0] });
  });

  it('finishing one set does not finish the other', async () => {
    const reg = await seedDay(db, date, PRICES);
    void reg;
    const zor = await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const p = randomUUID();
    let last = null;
    for (let i = 0; i < 5; i++) last = expectOk(await submitGuess(db, p, zor[i], ZOR_PRICES[i], now));
    expect(last!.results).not.toBeNull();
    expect(last!.results!.players).toBe(1);
    expect(last!.results!.perCar.map((c) => c.title)).toEqual([1, 2, 3, 4, 5].map((n) => `Zor Araç ${n}`));
    const s = await getTodayState(db, p, now, 'regular');
    if (s.status !== 'live') throw new Error('live');
    expect(s.results).toBeNull();
    expect(s.reveals).toEqual([]);
  });

  it('zor ranks only against zor players', async () => {
    const reg = await seedDay(db, date, PRICES);
    const zor = await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const a = randomUUID(), b = randomUUID(), c = randomUUID();
    await insertGuesses([
      ...zor.map((id, i) => guessRow(a, id, ZOR_PRICES[i], ZOR_PRICES[i])),
      ...zor.map((id, i) => guessRow(b, id, ZOR_PRICES[i] * 2, ZOR_PRICES[i])),
      ...reg.map((id, i) => guessRow(c, id, PRICES[i], PRICES[i])),
    ]);
    const r = await getDayResults(db, b, date, 'zor');
    expect(r).toMatchObject({ players: 2, rank: 2 });
  });

  it('a replaced zor car keeps its guesses inside zor', async () => {
    const reg = await seedDay(db, date, PRICES);
    const zor = await seedDay(db, date, ZOR_PRICES, { mode: 'zor' });
    const p = randomUUID();
    for (let i = 0; i < 5; i++) expectOk(await submitGuess(db, p, zor[i], ZOR_PRICES[i], now));
    const pull = await db.from('cars').update({ status: 'pulled' }).eq('id', zor[4]);
    if (pull.error) throw pull.error;
    const ins = await db.from('cars').insert({
      status: 'approved', mode: 'zor', play_date: date, position: 5, title: 'Zor Yedek', price: 950_000,
      photos: [{ path: 'test/yedek.webp', width: 1280, height: 960 }],
    }).select('id').single();
    if (ins.error) throw ins.error;
    const s = await getTodayState(db, p, now, 'zor');
    if (s.status !== 'live') throw new Error('live');
    expect(s.results).not.toBeNull();
    expect(s.cars.map((c) => c.id)).toEqual(zor);
    expect(await submitGuess(db, p, ins.data.id as string, 950_000, now)).toEqual({ ok: false, error: 'not_found' });
    const r = await getTodayState(db, p, now, 'regular');
    if (r.status !== 'live') throw new Error('live');
    expect(r.results).toBeNull();
    expect(r.cars.map((c) => c.id)).toEqual(reg);
  });

  it('zor not_live with 4 zor cars', async () => {
    await seedDay(db, date, PRICES);
    await seedDay(db, date, ZOR_PRICES.slice(0, 4), { mode: 'zor' });
    expect(await getTodayState(db, randomUUID(), now, 'zor')).toEqual({ status: 'not_live', date, mode: 'zor' });
    expect(await isSetLive(db, date, 'zor')).toBe(false);
    expect(await isSetLive(db, date, 'regular')).toBe(true);
  });
});
