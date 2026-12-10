import { createHash } from 'node:crypto';
import { MOSAIC_VERSION } from '@/lib/mosaic';

/** What a day's mosaic is made from: its approved cars, in position order. */
export type MosaicCar = { id: string; position: number; photos: { path: string }[] };

/**
 * Short fingerprint of the cars and photo files a mosaic is made from. It is part of the file names, so when a car
 * is pulled or a photo re-blurred the start page stops pointing at the old images (no database record needed).
 */
export function fingerprint(cars: MosaicCar[]): string {
  const key = JSON.stringify([MOSAIC_VERSION, cars.map((c) => [c.id, c.position, c.photos.map((p) => p.path)])]);
  return createHash('sha256').update(key).digest('hex').slice(0, 12);
}

/** Storage path prefix of a day's images: `<base>-tall.webp`, `-wide.webp`, `-tall-near.webp`, `-wide-near.webp`. */
export function mosaicBase(date: string, fp: string): string {
  return `mosaic/${date}/${fp}`;
}

/** The day's tile sheet: its photos as small tiles, reused by later days' mosaics. */
export function tilesPath(date: string): string {
  return `mosaic/tiles/${date}.webp`;
}
