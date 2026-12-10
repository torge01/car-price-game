// Layout of the start screen's photomosaic, shared by the server (which makes the images once a day, see
// src/server/mosaic/) and the start screen (which zooms out of them). The big picture is our own car picture,
// public/mosaic/car.webp (made by scripts/prepare-mosaic-car.mjs): a square that fades into BG at its edges, placed
// on a BG background of the screen's shape.

/** Tile size in the full mosaic images, in pixels. */
export const TILE = 40;
/** Tile size in the close-up image around the start cell, so the first part of the zoom stays sharp. */
export const NEAR_TILE = 96;
/** The close-up covers NEAR_SPAN × NEAR_SPAN tiles. */
export const NEAR_SPAN = 11;
/** Background colour around the car picture (the picture's edges fade into it). */
export const BG = "#0e0838";
/** Bumped when the way mosaics are made changes, so every day gets new files. */
export const MOSAIC_VERSION = 2;

export type Variant = "tall" | "wide";
export type Layout = { cols: number; rows: number; car: { x: number; y: number; size: number } };

/**
 * Grid size per screen shape, and where the car square goes on it (output pixels; it may run past the edges).
 * Phones crop the tall picture at the bottom, computers crop the wide one at the sides. The car sits between the
 * title at the top and the text and buttons at the bottom (the start screen is laid out like a poster).
 */
export const LAYOUTS: Record<Variant, Layout> = {
  tall: { cols: 28, rows: 61, car: { x: -155, y: 56, size: 1430 } },
  wide: { cols: 48, rows: 27, car: { x: 385, y: -168, size: 1150 } },
};

/** A point on the car's door, as a share of the car square: the zoom starts from the tile there. */
export const START_POINT = { x: 0.32, y: 0.5 };

export function startCell(v: Variant): { col: number; row: number } {
  const { car } = LAYOUTS[v];
  return {
    col: Math.floor((car.x + START_POINT.x * car.size) / TILE),
    row: Math.floor((car.y + START_POINT.y * car.size) / TILE),
  };
}

/** Top-left cell of the NEAR_SPAN × NEAR_SPAN close-up window: centred on the start cell, kept inside the grid. */
export function nearWindow(v: Variant): { col0: number; row0: number } {
  const { cols, rows } = LAYOUTS[v];
  const { col, row } = startCell(v);
  const half = Math.floor(NEAR_SPAN / 2);
  const clamp = (n: number, max: number) => Math.min(Math.max(0, n), max);
  return { col0: clamp(col - half, cols - NEAR_SPAN), row0: clamp(row - half, rows - NEAR_SPAN) };
}

export function variantFor(w: number, h: number): Variant {
  return w < h ? "tall" : "wide";
}
