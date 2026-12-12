import { archiveWindow, inArchive } from '@/lib/archive';
import { MAX_GUESS, MIN_GUESS } from '@/lib/format';
import { multiplier } from '@/lib/scoring';
import type { CarReveal, DayResults, Mode, ShelfDay, ShelfSet, TodayState } from '@/lib/types';
import type { Db } from '@/lib/supabase/admin';
import {
  buildReveal, choosePlayerCars, dayResultsFrom, getDayResults, holdsFivePositions, loadDayCars, toPhotoCar, toPublicCar,
} from '@/server/game';
import type { DayStatsRow, PublicCarRow } from '@/server/game';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Played = { cars: PublicCarRow[]; guessed: Set<string>; onDay: Set<string>; late: Set<string> };

/** Which of the day's cars this player guessed on the day, and which late, then the cars they play (see `choosePlayerCars`). */
async function loadPlayed(db: Db, playerId: string, dayCars: PublicCarRow[]): Promise<Played> {
  const ids = dayCars.map((c) => c.id);
  const [onRes, lateRes] = await Promise.all([
    db.from('guesses').select('car_id').eq('player_id', playerId).in('car_id', ids),
    db.from('late_guesses').select('car_id').eq('player_id', playerId).in('car_id', ids),
  ]);
  if (onRes.error) throw onRes.error;
  if (lateRes.error) throw lateRes.error;
  const onDay = new Set((onRes.data ?? []).map((g) => g.car_id as string));
  const late = new Set((lateRes.data ?? []).map((g) => g.car_id as string));
  return { ...choosePlayerCars(dayCars, new Set([...onDay, ...late])), onDay, late };
}

/** True when every slot was guessed on the day itself (no late guess in the mix). */
function allGuessedOnDay(p: Played): boolean {
  return p.cars.length > 0 && p.cars.every((c) => p.onDay.has(c.id));
}

/** The day's results once every slot is guessed: the stored on-day result if all guesses were on the day, else the archive one. */
async function finishedResults(db: Db, playerId: string, date: string, mode: Mode, p: Played): Promise<DayResults | null> {
  if (p.cars.length === 0 || p.guessed.size !== p.cars.length) return null;
  return allGuessedOnDay(p) ? getDayResults(db, playerId, date, mode) : getPastDayResults(db, playerId, date, mode);
}

/** A past day's score, counting this player's on-day and late guesses; the other players are the on-day ones only. */
export async function getPastDayResults(db: Db, playerId: string, date: string, mode: Mode): Promise<DayResults | null> {
  const statsRes = await db.rpc('archive_day_score_stats', { d: date, p_player: playerId, p_mode: mode }).single();
  if (statsRes.error) throw statsRes.error;
  const stats = statsRes.data as DayStatsRow;
  if (stats.score === null) return null;

  const { cars } = await loadPlayed(db, playerId, await loadDayCars(db, date, mode));
  const ids = cars.map((c) => c.id);
  const [priceRes, onRes, lateRes] = await Promise.all([
    db.from('cars').select('id, price').in('id', ids),
    db.from('guesses').select('car_id, multiplier, guess').eq('player_id', playerId).in('car_id', ids),
    db.from('late_guesses').select('car_id, multiplier, guess').eq('player_id', playerId).in('car_id', ids),
  ]);
  if (priceRes.error) throw priceRes.error;
  if (onRes.error) throw onRes.error;
  if (lateRes.error) throw lateRes.error;
  const priceOf = new Map((priceRes.data ?? []).map((p) => [p.id as string, Number(p.price)]));
  const guessOf = new Map(
    [...(lateRes.data ?? []), ...(onRes.data ?? [])].map((g) => [g.car_id as string, { multiplier: g.multiplier as number, guess: Number(g.guess) }]),
  );
  return dayResultsFrom(stats, cars, priceOf, guessOf);
}

/** Null when the date is outside the archive window or that day's set was not live. */
export async function getPastDayState(
  db: Db,
  playerId: string,
  date: string,
  mode: Mode,
  now: Date = new Date(),
): Promise<TodayState | null> {
  if (!inArchive(date, now)) return null;
  const dayCars = await loadDayCars(db, date, mode);
  if (!holdsFivePositions(dayCars)) return null;

  const played = await loadPlayed(db, playerId, dayCars);
  const [reveals, results] = await Promise.all([
    Promise.all(
      played.cars
        .filter((c) => played.guessed.has(c.id))
        .map((c) => buildReveal(db, c.id, playerId, c.title, played.onDay.has(c.id) ? 'car_guess_stats' : 'late_car_guess_stats')),
    ),
    finishedResults(db, playerId, date, mode, played),
  ]);

  const resultsOnDay = results !== null && allGuessedOnDay(played);
  if (mode === 'zor') {
    return { status: 'live', date, mode, cars: played.cars.map((c) => toPhotoCar(db, c)), reveals, results, mosaic: null, resultsOnDay };
  }
  return { status: 'live', date, mode, cars: played.cars.map((c) => toPublicCar(db, c)), reveals, results, mosaic: null, resultsOnDay };
}

export async function submitLateGuess(
  db: Db,
  playerId: string,
  carId: string,
  guess: number,
  now: Date = new Date(),
): Promise<
  | { ok: true; reveal: CarReveal; results: DayResults | null }
  | { ok: false; error: 'not_found' | 'not_open' | 'invalid_guess' }
> {
  if (!UUID_RE.test(carId)) return { ok: false, error: 'not_found' };
  const carRes = await db.from('cars').select('id, status, mode, play_date, position, price, title').eq('id', carId).maybeSingle();
  if (carRes.error) throw carRes.error;
  const car = carRes.data;
  if (!car || car.status !== 'approved' || !car.play_date) return { ok: false, error: 'not_found' };
  const date = car.play_date as string;
  const mode = car.mode as Mode;
  if (!inArchive(date, now)) return { ok: false, error: 'not_open' };
  if (!Number.isInteger(guess) || guess < MIN_GUESS || guess > MAX_GUESS) return { ok: false, error: 'invalid_guess' };
  const dayCars = await loadDayCars(db, date, mode);
  if (!holdsFivePositions(dayCars)) return { ok: false, error: 'not_open' };

  // One guess per slot: a slot guessed on the day keeps that guess, and a late guess on one car of the slot closes the others.
  const slotIds = dayCars.filter((c) => c.position === car.position).map((c) => c.id);
  const [onRes, lateRes] = await Promise.all([
    db.from('guesses').select('car_id', { count: 'exact', head: true }).eq('player_id', playerId).in('car_id', slotIds),
    db.from('late_guesses').select('car_id').eq('player_id', playerId).in('car_id', slotIds),
  ]);
  if (onRes.error) throw onRes.error;
  if (lateRes.error) throw lateRes.error;
  if ((onRes.count ?? 0) > 0) return { ok: false, error: 'not_found' };
  if ((lateRes.data ?? []).some((g) => g.car_id !== carId)) return { ok: false, error: 'not_found' };

  // First write wins, as on the day.
  const ins = await db
    .from('late_guesses')
    .upsert(
      { player_id: playerId, car_id: carId, guess, multiplier: multiplier(guess, Number(car.price)) },
      { onConflict: 'player_id,car_id', ignoreDuplicates: true },
    );
  if (ins.error) throw ins.error;

  const played = await loadPlayed(db, playerId, dayCars);
  const [reveal, results] = await Promise.all([
    buildReveal(db, carId, playerId, car.title as string, 'late_car_guess_stats'),
    finishedResults(db, playerId, date, mode, played),
  ]);
  return { ok: true, reveal, results };
}

type ShelfCar = { id: string; status: string; position: number };

/** The last 30 days, newest first, with this player's progress per set. No titles, prices or photos are read. */
export async function getArchiveShelf(db: Db, playerId: string, now: Date = new Date()): Promise<ShelfDay[]> {
  const { from, to } = archiveWindow(now);
  const [carsRes, onRes, lateRes] = await Promise.all([
    db.from('cars').select('id, status, mode, play_date, position').gte('play_date', from).lte('play_date', to).in('status', ['approved', 'pulled']),
    db.from('guesses').select('car_id, multiplier, cars!inner(play_date)').eq('player_id', playerId).gte('cars.play_date', from).lte('cars.play_date', to),
    db.from('late_guesses').select('car_id, multiplier, cars!inner(play_date)').eq('player_id', playerId).gte('cars.play_date', from).lte('cars.play_date', to),
  ]);
  if (carsRes.error) throw carsRes.error;
  if (onRes.error) throw onRes.error;
  if (lateRes.error) throw lateRes.error;

  const multOf = new Map<string, number>();
  for (const g of [...(lateRes.data ?? []), ...(onRes.data ?? [])]) multOf.set(g.car_id as string, Number(g.multiplier));

  const sets = new Map<string, Map<Mode, ShelfCar[]>>();
  for (const c of carsRes.data ?? []) {
    const date = c.play_date as string;
    const byMode = sets.get(date) ?? new Map<Mode, ShelfCar[]>();
    const list = byMode.get(c.mode as Mode) ?? [];
    list.push({ id: c.id as string, status: c.status as string, position: c.position as number });
    byMode.set(c.mode as Mode, list);
    sets.set(date, byMode);
  }

  const shelfSet = (dayCars: ShelfCar[] | undefined): ShelfSet | null => {
    if (!dayCars || !holdsFivePositions(dayCars)) return null;
    const { cars, guessed } = choosePlayerCars(dayCars, new Set(multOf.keys()));
    if (guessed.size === 0) return { status: 'open' };
    if (guessed.size < cars.length) return { status: 'progress', done: guessed.size, total: cars.length };
    const logSum = cars.reduce((sum, c) => sum + Math.log(multOf.get(c.id)!), 0);
    return { status: 'finished', score: Math.exp(logSum / cars.length) };
  };

  return [...sets.keys()]
    .sort()
    .reverse()
    .map((date) => ({ date, regular: shelfSet(sets.get(date)!.get('regular')), zor: shelfSet(sets.get(date)!.get('zor')) }))
    .filter((d) => d.regular !== null || d.zor !== null);
}
