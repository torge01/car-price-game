import 'server-only';
import sharp, { type OverlayOptions } from 'sharp';
import type { Db } from '@/lib/supabase/admin';
import type { Box } from '@/lib/types';

const MAX_WIDTH = 1280;
const WEBP_QUALITY = 72;
const BLUR_SIGMA = 25;
const BOX_EXPAND = 0.1;

/**
 * The listing site stamps the listing number (players could look up the price with it) into the top-left corner of
 * every photo. Instead of an AI scan, every new photo gets a fixed blurred patch there. Both sizes are a share of
 * the photo's WIDTH so tall and wide photos get the same-size patch. Tune on a real listing if digits peek out.
 */
export const TAG_PATCH = { width: 0.3, height: 0.08 };

export function listingTagBox(width: number, height: number): Box {
  return { x: 0, y: 0, w: TAG_PATCH.width, h: Math.min(1, (TAG_PATCH.height * width) / height) };
}

/** Box (relative) -> pixel rect expanded by 10 %, clamped; null when under 1 px. */
function pixelRect(box: Box, width: number, height: number) {
  if (![box.x, box.y, box.w, box.h].every(Number.isFinite)) return null;
  const w = box.w * width;
  const h = box.h * height;
  const left = Math.max(0, Math.floor(box.x * width - w * BOX_EXPAND));
  const top = Math.max(0, Math.floor(box.y * height - h * BOX_EXPAND));
  const right = Math.min(width, Math.ceil((box.x + box.w) * width + w * BOX_EXPAND));
  const bottom = Math.min(height, Math.ceil((box.y + box.h) * height + h * BOX_EXPAND));
  if (right - left < 1 || bottom - top < 1) return null;
  return { left, top, width: right - left, height: bottom - top };
}

/** Decode (JPEG/PNG/WebP/AVIF), rotate per EXIF, cap at 1280 px wide, blur boxes (+ the tag patch), encode WebP. */
export async function processPhoto(
  input: Buffer,
  boxes: Box[],
  opts?: { tagPatch?: boolean },
): Promise<{ data: Buffer; width: number; height: number }> {
  // Decode + resize once to raw pixels; blur and composite on raw buffers; encode WebP once.
  const resized = await sharp(input)
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = resized.info;
  const rawOpts = { raw: { width, height, channels } };
  const patches: OverlayOptions[] = [];
  const all = opts?.tagPatch ? [...boxes, listingTagBox(width, height)] : boxes;
  for (const box of all) {
    const rect = pixelRect(box, width, height);
    if (!rect) continue;
    const patch = await sharp(resized.data, rawOpts)
      .extract(rect)
      .blur(BLUR_SIGMA)
      .raw()
      .toBuffer({ resolveWithObject: true });
    patches.push({
      input: patch.data,
      raw: { width: patch.info.width, height: patch.info.height, channels: patch.info.channels },
      left: rect.left,
      top: rect.top,
    });
  }
  let pipeline = sharp(resized.data, rawOpts);
  if (patches.length) pipeline = pipeline.composite(patches);
  const data = await pipeline.webp({ quality: WEBP_QUALITY }).toBuffer();
  return { data, width, height };
}

type StoredPhoto = { path: string; width: number; height: number };

/** Blur one more box on a stored photo; swaps the file and DB entry, then deletes the old file. */
export async function blurStoredPhoto(db: Db, carId: string, index: number, box: Box): Promise<void> {
  const car = await db.from('cars').select('photos').eq('id', carId).maybeSingle();
  if (car.error) throw new Error(`blurStoredPhoto: could not load car: ${car.error.message}`);
  if (!car.data) throw new Error(`blurStoredPhoto: car ${carId} not found`);
  const photos = Array.isArray(car.data.photos) ? (car.data.photos as StoredPhoto[]) : [];
  if (!Number.isInteger(index) || index < 0 || index >= photos.length) {
    throw new Error(`blurStoredPhoto: photo index ${index} out of range (0..${photos.length - 1})`);
  }
  const old = photos[index];

  const dl = await db.storage.from('photos').download(old.path);
  if (dl.error || !dl.data) {
    throw new Error(`blurStoredPhoto: download failed: ${dl.error?.message ?? 'no data'}`);
  }
  const out = await processPhoto(Buffer.from(await dl.data.arrayBuffer()), [box]);
  if (!pixelRect(box, out.width, out.height)) {
    throw new Error('blurStoredPhoto: box covers no pixels, nothing to blur');
  }

  const newPath = `${crypto.randomUUID()}.webp`;
  const up = await db.storage.from('photos').upload(newPath, out.data, { contentType: 'image/webp', cacheControl: '31536000' });
  if (up.error) throw new Error(`blurStoredPhoto: upload failed: ${up.error.message}`);

  const next = photos.map((p, i) => (i === index ? { path: newPath, width: out.width, height: out.height } : p));
  // Compare-and-swap: only update if the whole photos array is still what we read.
  const upd = await db.from('cars').update({ photos: next }).eq('id', carId).eq('photos', JSON.stringify(photos)).select('id');
  if (upd.error) {
    await db.storage.from('photos').remove([newPath]);
    throw new Error(`blurStoredPhoto: could not update car: ${upd.error.message}`);
  }
  if (!upd.data || upd.data.length === 0) {
    await db.storage.from('photos').remove([newPath]);
    throw new Error('blurStoredPhoto: photo changed concurrently, retry');
  }
  const rm = await db.storage.from('photos').remove([old.path]);
  if (rm.error) throw new Error(`blurStoredPhoto: could not delete old file: ${rm.error.message}`);
}
