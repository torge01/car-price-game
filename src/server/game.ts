import type { Db } from '@/lib/supabase/admin';
import { normalizeSpecs } from '@/lib/specs';
import { istanbulDate } from '@/lib/day';
import { MAX_GUESS, MIN_GUESS } from '@/lib/format';
import { guessPosition, scorePosition } from '@/lib/histogram';
import { multiplier } from '@/lib/scoring';
import type { CarReveal, CarSpecs, DayMosaic, DayResults, Mode, PhotoCar, PublicCar, TodayState } from '@/lib/types';
import { fingerprint, mosaicBase } from '@/server/mosaic/names';

export type { Db };

type Photo = { path: string; width?: number; height?: number };
export type PublicCarRow = {
  id: string; status: string; position: number; title: string; city: string | null;
  district: string | null; listed_on: string | null; specs: CarSpecs; photos: Photo[];
};
// bigint columns may arrive as strings, hence Number(...) on read.
type CarStatsRow = {
  price: number | string; guess: number | string; multiplier: number; total: number; bins: number[];
  others: number; others_worse: number; guesses: (number | string)[] | null;
};
export type DayStatsRow = { score: number | null; players: number; worse: number; bins: number[] };

// Explicit column list: the `price` column is never selected for player-facing reads.
const PUBLIC_COLUMNS = 'id, status, position, title, city, district, listed_on, specs, photos';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function photoUrl(db: Db, path: string): string {
  return db.storage.from('photos').getPublicUrl(path).data.publicUrl;
}

export function toPhotoCar(db: Db, r: PublicCarRow): PhotoCar {
  return { id: r.id, position: r.position, photos: (r.photos ?? []).map((p) => photoUrl(db, p.path)) };
}

export function toPublicCar(db: Db, r: PublicCarRow): PublicCar {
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

/** Cars of the day in this mode that count (approved or pulled), without prices. */
export async function loadDayCars(db: Db, date: string, mode: Mode): Promise<PublicCarRow[]> {
  const { data, error } = await db
    .from('cars')
    .select(PUBLIC_COLUMNS)
    .eq('play_date', date)
    .eq('mode', mode)
    .in('status', ['approved', 'pulled'])
    .order('position');
  if (error) throw error;
  return (data ?? []) as PublicCarRow[];
}

/**
 * The day's cars as this player plays them: one per position that holds an approved car. If the player guessed a car
 * that was pulled from that position and replaced, they keep that car (its guess counts for the slot, as in SQL
 * `day_scores`, migration 0007); otherwise they get the approved car. A pulled car whose position was not refilled is
 * left out. `guessed` holds the ids of the returned cars the player has guessed.
 */
export function choosePlayerCars<T extends { id: string; status: string; position: number }>(
  dayCars: T[],
  mine: Set<string>,
): { cars: T[]; guessed: Set<string> } {
  const approved = dayCars.filter((c) => c.status === 'approved');
  const slots = new Set(approved.map((c) => c.position));
  const candidates = dayCars.filter((c) => slots.has(c.position));
  const cars = approved
    .map((a) => (mine.has(a.id) ? a : candidates.find((c) => c.position === a.position && c.status === 'pulled' && mine.has(c.id)) ?? a))
    .sort((x, y) => x.position - y.position);
  return { cars, guessed: new Set(cars.filter((c) => mine.has(c.id)).map((c) => c.id)) };
}

async function pickPlayerCars(db: Db, playerId: string, dayCars: PublicCarRow[]): Promise<{ cars: PublicCarRow[]; guessed: Set<string> }> {
  const slots = new Set(dayCars.filter((c) => c.status === 'approved').map((c) => c.position));
  const candidates = dayCars.filter((c) => slots.has(c.position));
  if (candidates.length === 0) return { cars: [], guessed: new Set() };
  const res = await db.from('guesses').select('car_id').eq('player_id', playerId).in('car_id', candidates.map((c) => c.id));
  if (res.error) throw res.error;
  return choosePlayerCars(dayCars, new Set((res.data ?? []).map((g) => g.car_id as string)));
}

/** Counted in SQL (`car_guess_stats`) so it stays correct past the API row cap. */
export async function buildReveal(
  db: Db,
  carId: string,
  playerId: string,
  title: string,
  fn: 'car_guess_stats' | 'late_car_guess_stats' = 'car_guess_stats',
): Promise<CarReveal> {
  const { data, error } = await db.rpc(fn, { p_car: carId, p_player: playerId }).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error('no stored guess for this player');
  const row = data as CarStatsRow;
  const price = Number(row.price);
  const guess = Number(row.guess);
  return {
    carId,
    title,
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

/** The shared tail of `getDayResults`: the stats row plus the cars played, their prices and the player's guesses. */
export function dayResultsFrom(
  stats: DayStatsRow,
  cars: { id: string; position: number; title: string }[],
  priceOf: Map<string, number>,
  guessOf: Map<string, { multiplier: number; guess: number }>,
): DayResults | null {
  if (stats.score === null) return null;
  return {
    score: stats.score,
    rank: stats.players > 1 ? stats.players - stats.worse : null,
    players: stats.players,
    histogram: { bins: stats.bins, youPos: scorePosition(stats.score) },
    perCar: cars.map((c) => {
      const mine = guessOf.get(c.id);
      return {
        position: c.position,
        title: c.title,
        multiplier: mine?.multiplier ?? 1,
        guess: mine?.guess ?? 0,
        price: priceOf.get(c.id) ?? 0,
      };
    }),
  };
}

/** Null unless the player has finished the day. Counts come from SQL (`day_score_stats`), not per-player rows. */
export async function getDayResults(db: Db, playerId: string, date: string, mode: Mode = 'regular'): Promise<DayResults | null> {
  const statsRes = await db.rpc('day_score_stats', { d: date, p_player: playerId, p_mode: mode }).single();
  if (statsRes.error) throw statsRes.error;
  const stats = statsRes.data as DayStatsRow;
  if (stats.score === null) return null;

  // The cars this player actually played (a replaced car they guessed stays theirs), then their prices.
  const { cars } = await pickPlayerCars(db, playerId, await loadDayCars(db, date, mode));
  const ids = cars.map((c) => c.id);
  const [priceRes, guessRes] = await Promise.all([
    db.from('cars').select('id, price').in('id', ids),
    db.from('guesses').select('car_id, multiplier, guess').eq('player_id', playerId).in('car_id', ids),
  ]);
  if (priceRes.error) throw priceRes.error;
  if (guessRes.error) throw guessRes.error;
  const priceOf = new Map((priceRes.data ?? []).map((p) => [p.id as string, Number(p.price)]));
  const byCar = new Map(
    (guessRes.data ?? []).map((g) => [g.car_id as string, { multiplier: g.multiplier as number, guess: Number(g.guess) }]),
  );

  return dayResultsFrom(stats, cars, priceOf, byCar);
}

/** True when the player has a guess for every slot of the day (see `pickPlayerCars`). */
async function hasFinishedDay(db: Db, playerId: string, date: string, mode: Mode): Promise<boolean> {
  const { cars, guessed } = await pickPlayerCars(db, playerId, await loadDayCars(db, date, mode));
  return cars.length > 0 && guessed.size === cars.length;
}

/**
 * The day's mosaic, named after its approved cars (the same for every player). The image files may not exist yet
 * (not built, or the cars just changed); the start screen then shows the plain car picture.
 */
function dayMosaic(db: Db, date: string, dayCars: PublicCarRow[]): DayMosaic | null {
  const approved = dayCars.filter((c) => c.status === 'approved');
  const first = approved.find((c) => c.position === 1)?.photos?.[0];
  if (new Set(approved.map((c) => c.position)).size !== 5 || !first) return null;
  const fp = fingerprint(approved.map((c) => ({ id: c.id, position: c.position, photos: c.photos ?? [] })));
  return { base: photoUrl(db, mosaicBase(date, fp)), start: photoUrl(db, first.path) };
}

/** Live when all 5 positions are held. A pulled car and its replacement share a position (migration 0006), so count positions. */
export function holdsFivePositions(dayCars: { position: number }[]): boolean {
  return new Set(dayCars.map((c) => c.position)).size === 5;
}

export async function isSetLive(db: Db, date: string, mode: Mode): Promise<boolean> {
  return holdsFivePositions(await loadDayCars(db, date, mode));
}

export async function getTodayState(db: Db, playerId: string, now: Date = new Date(), mode: Mode = 'regular'): Promise<TodayState> {
  const date = istanbulDate(now);
  const dayCars = await loadDayCars(db, date, mode);
  if (!holdsFivePositions(dayCars)) return { status: 'not_live', date, mode };

  const { cars: playable, guessed } = await pickPlayerCars(db, playerId, dayCars);

  const finished = playable.length > 0 && guessed.size === playable.length;
  const [reveals, results] = await Promise.all([
    Promise.all(playable.filter((c) => guessed.has(c.id)).map((c) => buildReveal(db, c.id, playerId, c.title))),
    finished ? getDayResults(db, playerId, date, mode) : null,
  ]);

  if (mode === 'zor') {
    return { status: 'live', date, mode, cars: playable.map((c) => toPhotoCar(db, c)), reveals, results, mosaic: null };
  }
  return {
    status: 'live', date, mode, cars: playable.map((c) => toPublicCar(db, c)), reveals, results, mosaic: dayMosaic(db, date, dayCars),
  };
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
  const carRes = await db.from('cars').select('id, status, mode, play_date, position, price, title').eq('id', carId).maybeSingle();
  if (carRes.error) throw carRes.error;
  const car = carRes.data;
  if (!car || car.status !== 'approved' || !car.play_date) return { ok: false, error: 'not_found' };
  if (car.play_date !== istanbulDate(now)) return { ok: false, error: 'day_over' };
  if (!Number.isInteger(guess) || guess < MIN_GUESS || guess > MAX_GUESS) {
    return { ok: false, error: 'invalid_guess' };
  }
  // A player who already guessed the car this one replaced keeps that guess for the slot: no second try.
  const replaced = await db.from('cars').select('id').eq('play_date', car.play_date).eq('mode', car.mode).eq('position', car.position).eq('status', 'pulled');
  if (replaced.error) throw replaced.error;
  const replacedIds = (replaced.data ?? []).map((c) => c.id as string);
  if (replacedIds.length > 0) {
    const prior = await db.from('guesses').select('car_id', { count: 'exact', head: true }).eq('player_id', playerId).in('car_id', replacedIds);
    if (prior.error) throw prior.error;
    if ((prior.count ?? 0) > 0) return { ok: false, error: 'not_found' };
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
    buildReveal(db, carId, playerId, car.title as string),
    hasFinishedDay(db, playerId, car.play_date, car.mode as Mode),
  ]);
  const results = finished ? await getDayResults(db, playerId, car.play_date, car.mode as Mode) : null;
  return { ok: true, reveal, results };
}
