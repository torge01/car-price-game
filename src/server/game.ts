import type { Db } from '@/lib/supabase/admin';
import { normalizeSpecs } from '@/lib/specs';
import { istanbulDate } from '@/lib/day';
import { MAX_GUESS, MIN_GUESS } from '@/lib/format';
import { guessPosition, scorePosition } from '@/lib/histogram';
import { multiplier } from '@/lib/scoring';
import type { CarReveal, CarSpecs, DayResults, PublicCar, TodayState } from '@/lib/types';

export type { Db };

type Photo = { path: string; width?: number; height?: number };
type PublicCarRow = {
  id: string; status: string; position: number; title: string; city: string | null;
  district: string | null; listed_on: string | null; specs: CarSpecs; photos: Photo[];
};
// bigint columns may arrive as strings, hence Number(...) on read.
type CarStatsRow = {
  price: number | string; guess: number | string; multiplier: number; total: number; bins: number[];
  others: number; others_worse: number; guesses: (number | string)[] | null;
};
type DayStatsRow = { score: number | null; players: number; worse: number; bins: number[] };

// Explicit column list: the `price` column is never selected for player-facing reads.
const PUBLIC_COLUMNS = 'id, status, position, title, city, district, listed_on, specs, photos';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function photoUrl(db: Db, path: string): string {
  return db.storage.from('photos').getPublicUrl(path).data.publicUrl;
}

function toPublicCar(db: Db, r: PublicCarRow): PublicCar {
  return {
    id: r.id,
    position: r.position,
    title: r.title,
    city: r.city,
    district: r.district,
    listedOn: r.listed_on,
    specs: normalizeSpecs(r.specs),
    photos: (r.photos ?? []).map((p) => photoUrl(db, p.path)),
  };
}

/** Cars of the day that count (approved or pulled), without prices. */
async function loadDayCars(db: Db, date: string): Promise<PublicCarRow[]> {
  const { data, error } = await db
    .from('cars')
    .select(PUBLIC_COLUMNS)
    .eq('play_date', date)
    .in('status', ['approved', 'pulled'])
    .order('position');
  if (error) throw error;
  return (data ?? []) as PublicCarRow[];
}

/** Counted in SQL (`car_guess_stats`) so it stays correct past the API row cap. */
async function buildReveal(db: Db, carId: string, playerId: string): Promise<CarReveal> {
  const { data, error } = await db.rpc('car_guess_stats', { p_car: carId, p_player: playerId }).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('no stored guess for this player');
  const row = data as CarStatsRow;
  const price = Number(row.price);
  const guess = Number(row.guess);
  return {
    carId,
    price,
    guess,
    multiplier: row.multiplier,
    histogram: {
      bins: row.bins,
      dots: row.guesses ? row.guesses.map((g) => guessPosition(Number(g), price)) : null,
      youPos: guessPosition(guess, price),
      total: row.total,
    },
    rank: row.others > 0 ? row.others - row.others_worse + 1 : null,
  };
}

/** Null unless the player has finished the day. Counts come from SQL (`day_score_stats`), not per-player rows. */
export async function getDayResults(db: Db, playerId: string, date: string): Promise<DayResults | null> {
  const [statsRes, carsRes] = await Promise.all([
    db.rpc('day_score_stats', { d: date, p_player: playerId }).single(),
    db.from('cars').select('id, position, title, price').eq('play_date', date).eq('status', 'approved').order('position'),
  ]);
  if (statsRes.error) throw statsRes.error;
  if (carsRes.error) throw carsRes.error;
  const stats = statsRes.data as DayStatsRow;
  if (stats.score === null) return null;

  const cars = carsRes.data ?? [];
  const guessRes = await db
    .from('guesses')
    .select('car_id, multiplier, guess')
    .eq('player_id', playerId)
    .in('car_id', cars.map((c) => c.id as string));
  if (guessRes.error) throw guessRes.error;
  const byCar = new Map(
    (guessRes.data ?? []).map((g) => [g.car_id as string, { multiplier: g.multiplier as number, guess: Number(g.guess) }]),
  );

  return {
    score: stats.score,
    rank: stats.players > 1 ? stats.players - stats.worse : null,
    players: stats.players,
    histogram: { bins: stats.bins, youPos: scorePosition(stats.score) },
    perCar: cars.map((c) => {
      const mine = byCar.get(c.id as string);
      return {
        position: c.position as number,
        title: c.title as string,
        multiplier: mine?.multiplier ?? 1,
        guess: mine?.guess ?? 0,
        price: Number(c.price),
      };
    }),
  };
}

/** True when the player has a guess for every approved car of the day. */
async function hasFinishedDay(db: Db, playerId: string, date: string): Promise<boolean> {
  const carsRes = await db.from('cars').select('id').eq('play_date', date).eq('status', 'approved');
  if (carsRes.error) throw carsRes.error;
  const ids = (carsRes.data ?? []).map((c) => c.id as string);
  if (ids.length === 0) return false;
  const guessRes = await db
    .from('guesses')
    .select('car_id', { count: 'exact', head: true })
    .eq('player_id', playerId)
    .in('car_id', ids);
  if (guessRes.error) throw guessRes.error;
  return guessRes.count === ids.length;
}

export async function getTodayState(db: Db, playerId: string, now: Date = new Date()): Promise<TodayState> {
  const date = istanbulDate(now);
  const dayCars = await loadDayCars(db, date);
  // Live when all 5 positions are held. A pulled car and its replacement share a position (migration 0006), so count positions.
  if (new Set(dayCars.map((c) => c.position)).size !== 5) return { status: 'not_live', date };

  const playable = dayCars.filter((c) => c.status === 'approved');
  const guessRes = await db
    .from('guesses')
    .select('car_id')
    .eq('player_id', playerId)
    .in('car_id', playable.map((c) => c.id));
  if (guessRes.error) throw guessRes.error;
  const guessed = new Set((guessRes.data ?? []).map((g) => g.car_id as string));

  const finished = playable.length > 0 && guessed.size === playable.length;
  const [reveals, results] = await Promise.all([
    Promise.all(playable.filter((c) => guessed.has(c.id)).map((c) => buildReveal(db, c.id, playerId))),
    finished ? getDayResults(db, playerId, date) : null,
  ]);

  return { status: 'live', date, cars: playable.map((c) => toPublicCar(db, c)), reveals, results };
}

export async function submitGuess(
  db: Db,
  playerId: string,
  carId: string,
  guess: number,
  now: Date = new Date(),
): Promise<
  | { ok: true; reveal: CarReveal; results: DayResults | null }
  | { ok: false; error: 'day_over' | 'not_found' | 'invalid_guess' }
> {
  if (!UUID_RE.test(carId)) return { ok: false, error: 'not_found' };
  const carRes = await db.from('cars').select('id, status, play_date, price').eq('id', carId).maybeSingle();
  if (carRes.error) throw carRes.error;
  const car = carRes.data;
  if (!car || car.status !== 'approved' || !car.play_date) return { ok: false, error: 'not_found' };
  if (car.play_date !== istanbulDate(now)) return { ok: false, error: 'day_over' };
  if (!Number.isInteger(guess) || guess < MIN_GUESS || guess > MAX_GUESS) {
    return { ok: false, error: 'invalid_guess' };
  }

  // First write wins: a retry (or a second, different guess) leaves the stored row untouched.
  const ins = await db
    .from('guesses')
    .upsert(
      { player_id: playerId, car_id: carId, guess, multiplier: multiplier(guess, Number(car.price)) },
      { onConflict: 'player_id,car_id', ignoreDuplicates: true },
    );
  if (ins.error) throw ins.error;

  const [reveal, finished] = await Promise.all([
    buildReveal(db, carId, playerId),
    hasFinishedDay(db, playerId, car.play_date),
  ]);
  const results = finished ? await getDayResults(db, playerId, car.play_date) : null;
  return { ok: true, reveal, results };
}
