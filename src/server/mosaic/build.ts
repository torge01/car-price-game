import 'server-only';
import sharp from 'sharp';
import type { Db } from '@/lib/supabase/admin';
import { addDays, istanbulDate } from '@/lib/day';
import { NEAR_TILE, TILE, type Variant } from '@/lib/mosaic';
import type { Tile } from './match';
import { fingerprint, mosaicBase, tilesPath, type MosaicCar } from './names';
import { CUTS, cutTiles, renderVariant, tileFrom } from './render';

const BUCKET = 'photos';
const CARS_PER_DAY = 5;
/** Earlier days whose tiles may join a mosaic. 28, so no mosaic holds a photo past the 30-day photo rule. */
const HISTORY_DAYS = 28;
const VARIANTS: Variant[] = ['tall', 'wide'];

export type EnsureResult = 'built' | 'exists' | 'incomplete' | 'no_photos';

type Row = { id: string; position: number; play_date: string; photos: { path?: unknown }[] | null };

function toCar(r: Row): MosaicCar {
  const photos = (Array.isArray(r.photos) ? r.photos : [])
    .map((p) => p?.path)
    .filter((p): p is string => typeof p === 'string')
    .map((path) => ({ path }));
  return { id: r.id, position: r.position, photos };
}

/** Approved regular cars of each date, in position order; complete = all 5 positions held by an approved car. */
async function loadMosaicDays(db: Db, dates: string[]): Promise<Map<string, { cars: MosaicCar[]; complete: boolean }>> {
  const out = new Map<string, { cars: MosaicCar[]; complete: boolean }>();
  if (dates.length === 0) return out;
  const { data, error } = await db
    .from('cars')
    .select('id, position, play_date, photos')
    .eq('status', 'approved')
    .eq('mode', 'regular')
    .in('play_date', dates)
    .order('position');
  if (error) throw error;
  for (const d of dates) {
    const cars = ((data ?? []) as Row[]).filter((r) => r.play_date === d).map(toCar);
    out.set(d, { cars, complete: new Set(cars.map((c) => c.position)).size === CARS_PER_DAY });
  }
  return out;
}

export async function loadMosaicDay(db: Db, date: string): Promise<{ cars: MosaicCar[]; complete: boolean }> {
  return (await loadMosaicDays(db, [date])).get(date)!;
}

/** Earlier days whose tile sheets a mosaic for `date` may use: already played when it is built, at most 28 back. */
export function historyDates(date: string, today: string): string[] {
  const end = date < today ? date : today;
  const out: string[] = [];
  for (let i = 1; i <= HISTORY_DAYS; i++) {
    const d = addDays(date, -i);
    if (d < end) out.push(d);
  }
  return out;
}

async function listNames(db: Db, folder: string): Promise<string[]> {
  const { data, error } = await db.storage.from(BUCKET).list(folder, { limit: 1000 });
  if (error) throw error;
  return (data ?? []).filter((e) => e.id !== null).map((e) => e.name);
}

async function download(db: Db, path: string): Promise<Buffer | null> {
  const { data, error } = await db.storage.from(BUCKET).download(path);
  if (error || !data) return null;
  return Buffer.from(await data.arrayBuffer());
}

async function upload(db: Db, path: string, body: Buffer, cacheControl: string) {
  const { error } = await db.storage.from(BUCKET).upload(path, body, { contentType: 'image/webp', cacheControl, upsert: true });
  if (error) throw new Error(`mosaic: could not upload ${path}: ${error.message}`);
}

/** One row per photo, CUTS tiles of TILE px side by side. */
async function sheetFrom(tiles: Tile[]): Promise<Buffer> {
  const rows = tiles.length / CUTS;
  const width = CUTS * TILE;
  const px = Buffer.alloc(width * rows * TILE * 3);
  tiles.forEach((t, i) => {
    const x0 = (i % CUTS) * TILE, y0 = Math.floor(i / CUTS) * TILE;
    for (let y = 0; y < TILE; y++) px.set(t.pixels.subarray(y * TILE * 3, (y + 1) * TILE * 3), ((y0 + y) * width + x0) * 3);
  });
  return sharp(px, { raw: { width, height: rows * TILE, channels: 3 } }).webp({ quality: 82 }).toBuffer();
}

async function tilesFromSheet(buf: Buffer, date: string): Promise<Tile[]> {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== CUTS * TILE || info.height % TILE !== 0) return [];
  const out: Tile[] = [];
  for (let row = 0; row < info.height / TILE; row++) {
    for (let c = 0; c < CUTS; c++) {
      const px = new Uint8Array(TILE * TILE * 3);
      for (let y = 0; y < TILE; y++) {
        const from = ((row * TILE + y) * info.width + c * TILE) * 3;
        px.set(data.subarray(from, from + TILE * 3), y * TILE * 3);
      }
      out.push(tileFrom(px, TILE, `${date}/${row}`));
    }
  }
  return out;
}

/**
 * Makes the day's mosaic images if the day has all 5 approved cars and they don't exist yet (or always, with
 * `force`). Uses the day's photos (a photo that can't be downloaded is skipped) plus tiles of up to 28 days already
 * played. Afterwards removes the day's images made from an older set of cars.
 */
export async function ensureDayMosaic(db: Db, date: string, opts: { force?: boolean; today?: string } = {}): Promise<EnsureResult> {
  const { cars, complete } = await loadMosaicDay(db, date);
  if (!complete) return 'incomplete';
  const fp = fingerprint(cars);
  const folder = `mosaic/${date}`;
  if (!opts.force && (await listNames(db, folder)).includes(`${fp}-tall.webp`)) return 'exists';

  // The day's photos, the first photo of position 1 first (the zoom starts from it).
  const paths = cars.flatMap((c) => c.photos.map((p) => p.path));
  const files = await Promise.all(paths.map((p) => download(db, p)));
  const small: Tile[] = [];
  const near: Tile[] = [];
  for (let i = 0; i < paths.length; i++) {
    const file = files[i];
    if (!file) {
      console.error(`mosaic: photo ${paths[i]} of ${date} could not be downloaded; left out`);
      continue;
    }
    try {
      const [s, n] = await cutTiles(file, paths[i], [TILE, NEAR_TILE]);
      small.push(...s);
      near.push(...n);
    } catch (e) {
      console.error(`mosaic: photo ${paths[i]} of ${date} could not be read; left out`, e);
    }
  }
  if (small.length === 0) return 'no_photos';
  await upload(db, tilesPath(date), await sheetFrom(small), '60');

  const sheets = await Promise.all(historyDates(date, opts.today ?? istanbulDate()).map(async (d) => {
    const buf = await download(db, tilesPath(d));
    return buf ? tilesFromSheet(buf, d).catch(() => []) : [];
  }));
  const allSmall = [...small, ...sheets.flat()];
  const allNear: (Tile | undefined)[] = [...near];
  const start = 1; // the middle square of the first photo

  const base = mosaicBase(date, fp);
  for (const v of VARIANTS) {
    const out = await renderVariant(v, allSmall, allNear, start);
    await upload(db, `${base}-${v}.webp`, out.full, '31536000');
    await upload(db, `${base}-${v}-near.webp`, out.near, '31536000');
  }
  // Keep only the images of the day's cars as they are now: if they changed while this build ran, a newer build
  // owns the day and these images (or older ones) are removed, never the newer build's.
  const current = fingerprint((await loadMosaicDay(db, date)).cars);
  const stale = (await listNames(db, folder)).filter((n) => !n.startsWith(`${current}-`)).map((n) => `${folder}/${n}`);
  if (stale.length) {
    const rm = await db.storage.from(BUCKET).remove(stale);
    if (rm.error) console.error(`mosaic: could not remove old images of ${date}`, rm.error);
  }
  return 'built';
}

/** For each complete day among `dates`: whether its current mosaic exists, and the phone image's address if so. */
export async function mosaicStatus(db: Db, dates: string[]): Promise<Record<string, { ready: boolean; url: string | null }>> {
  const days = await loadMosaicDays(db, dates);
  const out: Record<string, { ready: boolean; url: string | null }> = {};
  await Promise.all([...days].filter(([, d]) => d.complete).map(async ([date, d]) => {
    const path = `${mosaicBase(date, fingerprint(d.cars))}-tall.webp`;
    const ready = (await listNames(db, `mosaic/${date}`)).includes(path.split('/').pop()!);
    out[date] = { ready, url: ready ? db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null };
  }));
  return out;
}
