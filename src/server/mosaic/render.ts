import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { BG, LAYOUTS, NEAR_SPAN, NEAR_TILE, TILE, nearWindow, startCell, type Variant } from '@/lib/mosaic';
import { assign, cellMeans, compose, type Rgb, type Tile } from './match';

/** How far each tile moves toward its cell's colour, and how much of the big picture shows through. Tuned by eye. */
export const SHIFT = 0.8;
export const OVERLAY = 0.35;
/** Tiles cut from each photo: three squares along its long side and one closer square in the middle. */
export const CUTS = 4;
const QUALITY = 74;

const bgRgb: Rgb = [1, 3, 5].map((i) => parseInt(BG.slice(i, i + 2), 16)) as Rgb;

let carPicture: Promise<Buffer> | null = null;
/** Our own car picture (public/mosaic/car.webp; included in the server bundle by next.config.ts). */
function car(): Promise<Buffer> {
  carPicture ??= readFile(path.join(process.cwd(), 'public/mosaic/car.webp'));
  return carPicture;
}

function meanOf(pixels: Uint8Array): Rgb {
  let r = 0, g = 0, b = 0;
  const n = pixels.length / 3;
  for (let i = 0; i < pixels.length; i += 3) {
    r += pixels[i];
    g += pixels[i + 1];
    b += pixels[i + 2];
  }
  return [r / n, g / n, b / n];
}

export function tileFrom(pixels: Uint8Array, side: number, group: string): Tile {
  return { pixels, side, mean: meanOf(pixels), group };
}

/** The CUTS square tiles of one photo, at each of `sides` px (one array per side, same order). */
export async function cutTiles(photo: Buffer, group: string, sides: number[]): Promise<Tile[][]> {
  const big = Math.max(...sides);
  // Decode once, shrunk so the short side is twice the biggest tile.
  const { data, info } = await sharp(photo).rotate().removeAlpha()
    .resize({ width: big * 2, height: big * 2, fit: 'outside', withoutEnlargement: true })
    .raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const s = Math.min(w, h);
  const along = (t: number) => (w >= h ? { left: Math.round((w - s) * t), top: 0 } : { left: 0, top: Math.round((h - s) * t) });
  const z = Math.round(s * 0.7);
  const boxes = [
    { ...along(0), width: s, height: s },
    { ...along(0.5), width: s, height: s },
    { ...along(1), width: s, height: s },
    { left: Math.round((w - z) / 2), top: Math.round((h - z) / 2), width: z, height: z },
  ];
  const raw = { raw: { width: w, height: h, channels: 3 as const } };
  return Promise.all(sides.map((side) => Promise.all(boxes.map(async (box) => {
    const px = await sharp(data, raw).extract(box).resize(side, side).raw().toBuffer();
    return tileFrom(new Uint8Array(px), side, group);
  }))));
}

/**
 * The big picture for a variant: BG with the car square on it, `tile` px per grid cell. With `window`, only that
 * square of NEAR_SPAN cells (for the close-up).
 */
export async function renderTarget(v: Variant, tile: number, window?: { col0: number; row0: number }): Promise<Uint8Array> {
  const { cols, rows, car: rect } = LAYOUTS[v];
  const k = tile / TILE;
  const W = (window ? NEAR_SPAN : cols) * tile;
  const H = (window ? NEAR_SPAN : rows) * tile;
  const size = Math.round(rect.size * k);
  const x = Math.round(rect.x * k - (window?.col0 ?? 0) * tile);
  const y = Math.round(rect.y * k - (window?.row0 ?? 0) * tile);
  // The part of the car square that falls on the canvas (sharp can't place an image partly outside).
  const left = Math.max(0, -x), top = Math.max(0, -y);
  const width = Math.min(size, W - x) - left, height = Math.min(size, H - y) - top;
  const base = sharp({ create: { width: W, height: H, channels: 3, background: { r: bgRgb[0], g: bgRgb[1], b: bgRgb[2] } } });
  if (width <= 0 || height <= 0) return new Uint8Array(await base.raw().toBuffer());
  const piece = await sharp(await car()).resize(size, size).extract({ left, top, width, height }).removeAlpha().toBuffer();
  const out = await base.composite([{ input: piece, left: x + left, top: y + top }]).removeAlpha().raw().toBuffer();
  return new Uint8Array(out);
}

async function webp(pixels: Uint8Array, width: number, height: number): Promise<Buffer> {
  return sharp(pixels, { raw: { width, height, channels: 3 } }).webp({ quality: QUALITY }).toBuffer();
}

/**
 * The full mosaic and its close-up for one variant. `small` are all tiles at TILE px; `near` holds the same tiles at
 * NEAR_TILE px where available (the day's own photos), and only those may go in the close-up window. The start cell
 * gets `start` (an index into both).
 */
export async function renderVariant(v: Variant, small: Tile[], near: (Tile | undefined)[], start: number): Promise<{ full: Buffer; near: Buffer }> {
  const { cols, rows } = LAYOUTS[v];
  const target = await renderTarget(v, TILE);
  const means = cellMeans(target, cols * TILE, cols, rows, TILE);
  const { col, row } = startCell(v);
  const { col0, row0 } = nearWindow(v);
  const sharpOnes = near.flatMap((t, i) => (t ? [i] : []));
  const inWindow = (cell: number) => {
    const c = cell % cols, r = Math.floor(cell / cols);
    return c >= col0 && c < col0 + NEAR_SPAN && r >= row0 && r < row0 + NEAR_SPAN;
  };
  const picks = assign(means, cols, small, {
    radius: 2,
    fixed: new Map([[row * cols + col, start]]),
    allowed: (cell) => (inWindow(cell) ? sharpOnes : null),
  });
  const full = new Uint8Array(target.length);
  compose(full, target, cols, rows, TILE, picks, small, means, { shift: SHIFT, overlay: OVERLAY, gap: 1 });

  const nearTarget = await renderTarget(v, NEAR_TILE, { col0, row0 });
  const nearPicks: number[] = [];
  const nearMeans: Rgb[] = [];
  for (let r = row0; r < row0 + NEAR_SPAN; r++) {
    for (let c = col0; c < col0 + NEAR_SPAN; c++) {
      nearPicks.push(picks[r * cols + c]);
      nearMeans.push(means[r * cols + c]);
    }
  }
  const nearTiles = near.map((t, i) => t ?? small[i]);
  const close = new Uint8Array(nearTarget.length);
  compose(close, nearTarget, NEAR_SPAN, NEAR_SPAN, NEAR_TILE, nearPicks, nearTiles, nearMeans, {
    shift: SHIFT, overlay: OVERLAY, gap: Math.round(NEAR_TILE / TILE),
  });
  return {
    full: await webp(full, cols * TILE, rows * TILE),
    near: await webp(close, NEAR_SPAN * NEAR_TILE, NEAR_SPAN * NEAR_TILE),
  };
}
