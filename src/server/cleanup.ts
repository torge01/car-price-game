import type { Db } from '@/lib/supabase/admin';
import { addDays } from '@/lib/day';

const PHOTO_RETENTION_DAYS = 30;
const UPLOAD_RETENTION_DAYS = 7;
const PAGE = 1000;
const DATE_FOLDER = /^\d{4}-\d{2}-\d{2}$/;

const asPaths = (v: unknown): string[] => (Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string') : []);

/**
 * Deletes the public photos of cars played more than 30 days before `today`, then empties their `photos`.
 * Returns the number of files deleted.
 */
export async function purgeOldPhotos(db: Db, today: string): Promise<number> {
  const cutoff = addDays(today, -PHOTO_RETENTION_DAYS);
  const { data, error } = await db.from('cars').select('id, photos').lt('play_date', cutoff).neq('photos', '[]');
  if (error) throw error;

  let deleted = 0;
  for (const car of data ?? []) {
    const photos = Array.isArray(car.photos) ? (car.photos as { path?: unknown }[]) : [];
    const paths = photos.map((p) => p.path).filter((p): p is string => typeof p === 'string');
    if (paths.length === 0) continue;
    const rm = await db.storage.from('photos').remove(paths);
    if (rm.error) {
      console.error('purgeOldPhotos: could not delete photos of car', car.id, rm.error);
      continue; // left in place, so the next run retries
    }
    const upd = await db.from('cars').update({ photos: [] }).eq('id', car.id);
    if (upd.error) console.error('purgeOldPhotos: photos deleted but car not cleared', car.id, upd.error);
    deleted += paths.length;
  }
  return deleted;
}

/**
 * Deletes start-screen mosaic files (src/server/mosaic/): a day's images once the day is over (kept one day longer,
 * so a late-night player still sees them), and a day's tile sheet 30 days after the day, like the photos it holds.
 * Returns the number of files deleted.
 */
export async function purgeOldMosaics(db: Db, today: string): Promise<number> {
  const dayCutoff = addDays(today, -1);
  const tileCutoff = addDays(today, -PHOTO_RETENTION_DAYS);
  const doomed: string[] = [];
  for (const e of await listAll(db, 'photos', 'mosaic')) {
    if (e.id === null && DATE_FOLDER.test(e.name) && e.name < dayCutoff) {
      for (const f of await listAll(db, 'photos', `mosaic/${e.name}`)) if (f.id !== null) doomed.push(`mosaic/${e.name}/${f.name}`);
    }
  }
  for (const f of await listAll(db, 'photos', 'mosaic/tiles')) {
    const date = f.name.replace(/\.webp$/, '');
    if (f.id !== null && DATE_FOLDER.test(date) && date < tileCutoff) doomed.push(`mosaic/tiles/${f.name}`);
  }
  let deleted = 0;
  for (let i = 0; i < doomed.length; i += PAGE) {
    const batch = doomed.slice(i, i + PAGE);
    const rm = await db.storage.from('photos').remove(batch);
    if (rm.error) {
      console.error('purgeOldMosaics: could not delete', batch.length, 'files', rm.error);
      continue;
    }
    deleted += batch.length;
  }
  return deleted;
}

/**
 * Sweeps the private 'uploads' bucket:
 *  (a) originals still listed on approved/pulled cars (the delete at approve time failed);
 *  (b) files in date folders older than 7 days that no draft's source_paths references.
 * Returns the number of files deleted.
 */
export async function purgeStaleUploads(db: Db, today: string): Promise<number> {
  let deleted = 0;

  const { data: placed, error: placedErr } = await db
    .from('cars')
    .select('id, source_paths')
    .neq('status', 'draft')
    .neq('source_paths', '[]');
  if (placedErr) throw placedErr;
  for (const car of placed ?? []) {
    const paths = asPaths(car.source_paths);
    if (paths.length === 0) continue;
    const rm = await db.storage.from('uploads').remove(paths);
    if (rm.error) {
      console.error('purgeStaleUploads: could not delete leftovers of car', car.id, rm.error);
      continue;
    }
    const clr = await db.from('cars').update({ source_paths: [] }).eq('id', car.id);
    if (clr.error) console.error('purgeStaleUploads: files deleted but car not cleared', car.id, clr.error);
    deleted += paths.length;
  }

  const { data: drafts, error: draftsErr } = await db.from('cars').select('source_paths').eq('status', 'draft');
  if (draftsErr) throw draftsErr;
  const referenced = new Set<string>();
  for (const d of drafts ?? []) for (const p of asPaths(d.source_paths)) referenced.add(p);

  const cutoff = addDays(today, -UPLOAD_RETENTION_DAYS);
  const root = await listAll(db, 'uploads', '');
  const oldFolders = root.filter((e) => e.id === null && DATE_FOLDER.test(e.name) && e.name < cutoff);
  for (const folder of oldFolders) {
    const files = await listAll(db, 'uploads', folder.name);
    const orphans = files.filter((f) => f.id !== null).map((f) => `${folder.name}/${f.name}`).filter((p) => !referenced.has(p));
    if (orphans.length === 0) continue;
    const rm = await db.storage.from('uploads').remove(orphans);
    if (rm.error) {
      console.error('purgeStaleUploads: could not delete orphans in', folder.name, rm.error);
      continue;
    }
    deleted += orphans.length;
  }
  return deleted;
}

type Entry = { name: string; id: string | null };

/** Lists every entry of a bucket under `folder` (or the bucket root for ''), following pages of PAGE. */
async function listAll(db: Db, bucket: string, folder: string): Promise<Entry[]> {
  const out: Entry[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await db.storage.from(bucket).list(folder, { limit: PAGE, offset });
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}
