import type { Db } from '@/lib/supabase/admin';
import { addDays, isCalendarDate, istanbulDate } from '@/lib/day';
import { MAX_GUESS, MIN_GUESS } from '@/lib/format';
import { rewriteWarningsForPhotos } from '@/lib/photoWarnings';
import type { CarSpecs, Mode } from '@/lib/types';
import { MAX_APPROVE_PHOTOS, normalizeSpecs, SPEC_LIST_KEYS, SPEC_NUMBER_KEYS, SPEC_TEXT_KEYS } from '@/lib/specs';

export const CARS_PER_DAY = 5;

export type UpcomingDay = { date: string; filled: number; live: boolean; zorFilled: number; zorLive: boolean };
export type DraftSummary = { id: string; title: string; createdAt: string };

/**
 * `days` consecutive dates from `from`; `filled` counts the positions held by approved or pulled cars of each mode (`filled` regular, `zorFilled` zor) (a draft may hold
 * a slot too, it just does not count). A pulled car and its replacement share a position, so they count once.
 */
export async function listUpcoming(db: Db, from: string, days: number): Promise<UpcomingDay[]> {
  const dates = Array.from({ length: days }, (_, i) => addDays(from, i));
  const { data, error } = await db
    .from('cars')
    .select('play_date, position, mode')
    .in('status', ['approved', 'pulled'])
    .gte('play_date', dates[0])
    .lte('play_date', dates[dates.length - 1]);
  if (error) throw error;
  const held = new Map<string, Set<number>>();
  for (const row of data) {
    const key = `${row.mode}:${row.play_date}`;
    if (!held.has(key)) held.set(key, new Set());
    held.get(key)!.add(row.position);
  }
  return dates.map((date) => {
    const filled = held.get(`regular:${date}`)?.size ?? 0;
    const zorFilled = held.get(`zor:${date}`)?.size ?? 0;
    return { date, filled, live: filled >= CARS_PER_DAY, zorFilled, zorLive: zorFilled >= CARS_PER_DAY };
  });
}

export type ScheduledCar = {
  id: string; title: string; mode: Mode; status: 'draft' | 'approved' | 'pulled'; playDate: string; position: number | null; photoCount: number;
};

/** Every car (any status) with a play date in `from..to` inclusive, by date then position. Lets the owner reach live, played and pulled cars. */
export async function listScheduledCars(db: Db, from: string, to: string): Promise<ScheduledCar[]> {
  const { data, error } = await db
    .from('cars')
    .select('id, title, mode, status, play_date, position, photos')
    .gte('play_date', from)
    .lte('play_date', to)
    .order('play_date', { ascending: true })
    .order('position', { ascending: true })
    .order('status', { ascending: true }); // same slot: approved/draft before the pulled car it replaced
  if (error) throw error;
  return data.map((r) => ({
    id: r.id, title: r.title, mode: r.mode as Mode, status: r.status, playDate: r.play_date as string, position: r.position,
    photoCount: Array.isArray(r.photos) ? r.photos.length : 0,
  }));
}

export async function listDrafts(db: Db): Promise<DraftSummary[]> {
  const { data, error } = await db
    .from('cars')
    .select('id, title, created_at')
    .eq('status', 'draft')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data.map((r) => ({ id: r.id, title: r.title, createdAt: r.created_at }));
}

export const MAX_PHOTOS = MAX_APPROVE_PHOTOS;

export type StoredPhoto = { path: string; width: number; height: number };
export type CarPatch = Partial<{
  title: string; city: string | null; district: string | null; listedOn: string | null; specs: CarSpecs;
  description: string; price: number | null; photos: StoredPhoto[]; playDate: string | null; position: number | null; mode: Mode;
}>;
export type UpdateError =
  | 'price_locked' | 'slot_taken' | 'invalid_photos' | 'not_found' | 'no_slot'
  | 'slot_locked' | 'invalid_price' | 'invalid_date' | 'invalid_position' | 'invalid_field' | 'invalid_mode' | 'conflict';
export type UpdateResult = { ok: true } | { ok: false; error: UpdateError; blocker?: { id: string; title: string } };
export type ApproveError = 'no_price' | 'no_title' | 'no_photos' | 'too_many_photos' | 'no_slot' | 'not_draft' | 'not_found';

const MAX_TITLE = 200;
const MAX_SHORT = 100;
const MAX_DESCRIPTION = 20_000;

const isStrOrNull = (v: unknown, max: number) => v === null || (typeof v === 'string' && v.length <= max);
const isNumOrNull = (v: unknown) => v === null || (typeof v === 'number' && Number.isFinite(v));
const isStrList = (v: unknown) => Array.isArray(v) && v.length <= 50 && v.every((x) => typeof x === 'string' && x.length <= MAX_SHORT);

/** Each key may be missing (an old-shape car: stored as null) or must have the right type. */
function validSpecs(v: unknown): v is CarSpecs {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const s = v as Record<string, unknown>;
  const opt = (k: string, ok: (x: unknown) => boolean) => s[k] === undefined || ok(s[k]);
  return (
    SPEC_NUMBER_KEYS.every((k) => opt(k, isNumOrNull)) &&
    SPEC_TEXT_KEYS.every((k) => opt(k, (x) => isStrOrNull(x, MAX_SHORT))) &&
    SPEC_LIST_KEYS.every((k) => opt(k, isStrList)) &&
    opt('heavyDamage', (x) => x === null || typeof x === 'boolean')
  );
}

function sameEntry(a: StoredPhoto, b: StoredPhoto) {
  return a.path === b.path && a.width === b.width && a.height === b.height;
}

type CarRow = {
  status: string; mode: Mode; photos: StoredPhoto[]; ai_warnings: string[]; play_date: string | null; position: number | null;
};

export async function updateCar(db: Db, id: string, patch: CarPatch): Promise<UpdateResult> {
  const has = <K extends keyof CarPatch>(k: K) => Object.hasOwn(patch, k) && patch[k] !== undefined;

  if (has('title') && !(typeof patch.title === 'string' && patch.title.length <= MAX_TITLE)) return fail('invalid_field');
  if (has('description') && !(typeof patch.description === 'string' && patch.description.length <= MAX_DESCRIPTION)) return fail('invalid_field');
  if (has('city') && !isStrOrNull(patch.city, MAX_SHORT)) return fail('invalid_field');
  if (has('district') && !isStrOrNull(patch.district, MAX_SHORT)) return fail('invalid_field');
  if (has('specs') && !validSpecs(patch.specs)) return fail('invalid_field');
  // `null` (clear the price) is checked against the status below; drafts only.
  if (has('price') && patch.price !== null && !(Number.isInteger(patch.price) && patch.price! >= MIN_GUESS && patch.price! <= MAX_GUESS)) return fail('invalid_price');
  if (has('listedOn') && patch.listedOn !== null && !isCalendarDate(patch.listedOn)) return fail('invalid_date');
  if (has('playDate') && patch.playDate !== null && !isCalendarDate(patch.playDate)) return fail('invalid_date');
  if (has('position') && patch.position !== null && !(Number.isInteger(patch.position) && patch.position! >= 1 && patch.position! <= 5)) {
    return fail('invalid_position');
  }
  if (has('mode') && patch.mode !== 'regular' && patch.mode !== 'zor') return fail('invalid_mode');
  if (has('photos') && !Array.isArray(patch.photos)) return fail('invalid_photos');

  const found = await db.from('cars').select('status, mode, photos, ai_warnings, play_date, position').eq('id', id).maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) return fail('not_found');
  const car = found.data as CarRow;

  const update: Record<string, unknown> = {};
  let removed: string[] = [];
  let photosBefore: StoredPhoto[] | null = null;

  if (has('photos')) {
    const next = patch.photos!;
    const current = Array.isArray(car.photos) ? car.photos : [];
    const seen = new Set<string>();
    for (const p of next) {
      const match = typeof p === 'object' && p !== null && current.find((c) => sameEntry(c, p));
      if (!match || seen.has(match.path)) return fail('invalid_photos');
      seen.add(match.path);
    }
    if (next.length === 0 && car.status === 'approved') return fail('invalid_photos');
    // Only canonical entries are stored, whatever extra keys the client sent.
    update.photos = next.map((p) => ({ path: p.path, width: p.width, height: p.height }));
    update.ai_warnings = rewriteWarningsForPhotos(
      Array.isArray(car.ai_warnings) ? car.ai_warnings : [],
      current.map((p) => p.path),
      next.map((p) => p.path),
    );
    removed = current.filter((c) => !seen.has(c.path)).map((c) => c.path);
    photosBefore = current;
  }

  if (has('price') && patch.price === null && car.status !== 'draft') return fail('invalid_price');

  const playDate = has('playDate') ? patch.playDate ?? null : car.play_date;
  const position = has('position') ? patch.position ?? null : car.position;
  const mode = has('mode') ? patch.mode! : car.mode;
  const slotChanges = playDate !== car.play_date || position !== car.position || mode !== car.mode;
  if (car.status !== 'draft' && slotChanges) {
    // A live (approved/pulled) car keeps its slot on record. A pulled car no longer blocks it (migration 0006),
    // so a replacement can take the position; the pulled one itself never moves.
    if (playDate === null || position === null) return fail('no_slot');
    if (car.status === 'pulled') return fail('slot_locked');
    // Approved: frozen once its day has started (or passed) or any guess exists, since guesses are keyed by the day.
    if (car.play_date !== null && car.play_date <= istanbulDate()) return fail('slot_locked');
    const g = await db.from('guesses').select('car_id', { count: 'exact', head: true }).eq('car_id', id);
    if (g.error) throw g.error;
    if ((g.count ?? 0) > 0) return fail('slot_locked');
  }

  if (has('title')) update.title = patch.title;
  if (has('city')) update.city = patch.city;
  if (has('district')) update.district = patch.district;
  if (has('listedOn')) update.listed_on = patch.listedOn;
  if (has('specs')) update.specs = normalizeSpecs(patch.specs);
  if (has('description')) update.description = patch.description;
  if (has('price')) update.price = patch.price;
  if (has('playDate')) update.play_date = patch.playDate;
  if (has('position')) update.position = patch.position;
  if (has('mode')) update.mode = patch.mode;
  if (Object.keys(update).length === 0) return { ok: true };
  update.updated_at = new Date().toISOString();

  // Compare-and-swap on the photo list so a concurrent blur is never overwritten.
  // The status filter stops a concurrent approve/pull between our read and this write from being overridden.
  let q = db.from('cars').update(update).eq('id', id).eq('status', car.status);
  if (photosBefore) q = q.eq('photos', JSON.stringify(photosBefore));
  const res = await q.select('id');
  if (res.error) {
    const msg = `${res.error.message} ${res.error.details ?? ''}`;
    if (res.error.code === '23505' && msg.includes('cars_slot')) {
      // Name the car that actually holds the slot, not a pulled car sharing it.
      const b = await db.from('cars').select('id, title').eq('play_date', playDate).eq('mode', mode).eq('position', position).neq('status', 'pulled').maybeSingle();
      return { ok: false, error: 'slot_taken', ...(b.data ? { blocker: { id: b.data.id as string, title: b.data.title as string } } : {}) };
    }
    // The price lock lives in a DB trigger (migration 0004), so the check and the write are atomic.
    if (res.error.message.includes('price_locked')) return fail('price_locked');
    throw res.error;
  }
  if (!res.data || res.data.length === 0) return fail('conflict');

  if (removed.length) {
    // Only after the DB no longer references them. A failure here only leaves orphans: log, never fail the save.
    const rm = await db.storage.from('photos').remove(removed);
    if (rm.error) console.error('updateCar: could not delete removed photos', removed, rm.error);
  }
  return { ok: true };
}

function fail(error: UpdateError): UpdateResult {
  return { ok: false, error };
}

export type ApproveResult = { ok: true } | { ok: false; errors: ApproveError[] };

/** Draft -> approved. Collects every problem; on success deletes the originals from `uploads`. */
export async function approveCar(db: Db, id: string): Promise<ApproveResult> {
  const found = await db
    .from('cars')
    .select('status, title, price, photos, play_date, position, source_paths')
    .eq('id', id)
    .maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) return { ok: false, errors: ['not_found'] };
  const c = found.data;

  const errors: ApproveError[] = [];
  if (c.status !== 'draft') errors.push('not_draft');
  if (c.price === null || c.price === undefined) errors.push('no_price');
  if (typeof c.title !== 'string' || c.title.trim() === '') errors.push('no_title');
  const photoCount = Array.isArray(c.photos) ? c.photos.length : 0;
  if (photoCount === 0) errors.push('no_photos');
  if (photoCount > MAX_PHOTOS) errors.push('too_many_photos');
  if (c.play_date === null || c.position === null) errors.push('no_slot');
  if (errors.length) return { ok: false, errors };

  const upd = await db.from('cars').update({ status: 'approved', updated_at: new Date().toISOString() }).eq('id', id).eq('status', 'draft').select('id');
  if (upd.error) throw upd.error;
  if (!upd.data || upd.data.length === 0) return { ok: false, errors: ['not_draft'] };

  // The car is approved now. Deleting the originals is best effort: a failure keeps the paths for a later sweep.
  const paths = Array.isArray(c.source_paths) ? (c.source_paths as string[]) : [];
  if (paths.length) {
    try {
      const rm = await db.storage.from('uploads').remove(paths);
      if (rm.error) throw rm.error;
      const clr = await db.from('cars').update({ source_paths: [] }).eq('id', id);
      if (clr.error) throw clr.error;
    } catch (e) {
      console.error(`approveCar: car ${id} approved, but its original uploads were not cleaned up`, paths, e);
    }
  }
  return { ok: true };
}

/** approved -> pulled. Throws `Error('pullCar: car not found or not approved')` for any other state. */
export async function pullCar(db: Db, id: string): Promise<void> {
  const res = await db
    .from('cars')
    .update({ status: 'pulled', updated_at: new Date().toISOString() })
    .eq('id', id)
    .eq('status', 'approved')
    .select('id');
  if (res.error) throw res.error;
  if (!res.data || res.data.length === 0) throw new Error('pullCar: car not found or not approved');
}

export type DeleteDraftResult = { ok: true } | { ok: false; error: 'not_found' | 'not_draft' };

/** Discards a draft: the row first, then its stored photos and uploaded originals (best effort, logged). Only drafts can go. */
export async function deleteDraft(db: Db, id: string): Promise<DeleteDraftResult> {
  const found = await db.from('cars').select('status, photos, source_paths').eq('id', id).maybeSingle();
  if (found.error) throw found.error;
  if (!found.data) return { ok: false, error: 'not_found' };
  if (found.data.status !== 'draft') return { ok: false, error: 'not_draft' };

  const del = await db.from('cars').delete().eq('id', id).eq('status', 'draft').select('id');
  if (del.error) throw del.error;
  if (!del.data || del.data.length === 0) return { ok: false, error: 'not_draft' };

  const photoPaths = (Array.isArray(found.data.photos) ? (found.data.photos as StoredPhoto[]) : []).map((p) => p.path);
  const sourcePaths = Array.isArray(found.data.source_paths) ? (found.data.source_paths as string[]) : [];
  for (const [bucket, paths] of [['photos', photoPaths], ['uploads', sourcePaths]] as const) {
    if (paths.length === 0) continue;
    try {
      const rm = await db.storage.from(bucket).remove(paths);
      if (rm.error) throw rm.error;
    } catch (e) {
      console.error(`deleteDraft: draft ${id} deleted, but its ${bucket} files were not removed`, paths, e);
    }
  }
  return { ok: true };
}

export type EditorCar = {
  id: string; mode: Mode; status: 'draft' | 'approved' | 'pulled'; title: string; city: string | null; district: string | null;
  listedOn: string | null; specs: CarSpecs; description: string; price: number | null; playDate: string | null;
  position: number | null; photos: StoredPhoto[]; aiWarnings: string[]; guessCount: number; updatedAt: string; slotLocked: boolean;
};

export async function getCarForEdit(db: Db, id: string): Promise<EditorCar | null> {
  const { data, error } = await db.from('cars').select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const g = await db.from('guesses').select('car_id', { count: 'exact', head: true }).eq('car_id', id);
  if (g.error) throw g.error;
  return {
    id: data.id, mode: data.mode as Mode, status: data.status, title: data.title, city: data.city, district: data.district,
    listedOn: data.listed_on, specs: normalizeSpecs(data.specs), description: data.description,
    price: data.price === null ? null : Number(data.price), playDate: data.play_date, position: data.position,
    photos: data.photos ?? [], aiWarnings: data.ai_warnings ?? [], guessCount: g.count ?? 0, updatedAt: data.updated_at,
    slotLocked: data.status === 'pulled' || (data.status === 'approved' && ((data.play_date ?? '') <= istanbulDate() || (g.count ?? 0) > 0)),
  };
}
