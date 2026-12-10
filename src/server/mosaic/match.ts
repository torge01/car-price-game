// The photomosaic itself, on raw RGB pixels (no image library, so it is easy to test): which small photo goes in
// which grid cell, and how each one is blended into the big picture.

export type Rgb = [number, number, number];
/** A small square photo: RGB pixels `side`×`side`, its average colour, and which source photo it was cut from. */
export type Tile = { pixels: Uint8Array; side: number; mean: Rgb; group: string };

/** Each use of a tile makes it a little less likely to be picked again (in squared Lab distance), so more photos show. */
const USE_PENALTY = 6;
/** Brightness kept on the thin line between tiles. */
const GAP_DIM = 0.45;

const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);

/** sRGB → CIELAB (D65): a colour space where equal distances look about equally different. */
export function toLab([r, g, b]: Rgb): [number, number, number] {
  const R = lin(r), G = lin(g), B = lin(b);
  const x = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fx = f(x), fy = f(y), fz = f(z);
  const L = 116 * fy - 16;
  return [L <= 0 ? 0 : L, y === 0 && x === 0 ? 0 : 500 * (fx - fy), y === 0 && z === 0 ? 0 : 200 * (fy - fz)];
}

/** Average colour of each `tile`-px cell of an RGB image `width` pixels wide that holds cols×rows cells. */
export function cellMeans(img: Uint8Array, width: number, cols: number, rows: number, tile: number): Rgb[] {
  const out: Rgb[] = [];
  const n = tile * tile;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let R = 0, G = 0, B = 0;
      for (let y = r * tile; y < (r + 1) * tile; y++) {
        for (let x = c * tile; x < (c + 1) * tile; x++) {
          const i = (y * width + x) * 3;
          R += img[i];
          G += img[i + 1];
          B += img[i + 2];
        }
      }
      out.push([R / n, G / n, B / n]);
    }
  }
  return out;
}

/**
 * For each cell (row by row), the index of the tile closest in colour, skipping tiles cut from a photo already
 * placed within `radius` cells (if every candidate is skipped, the closest is used anyway). `fixed` puts a given tile
 * on a cell; `allowed` limits a cell to some tiles (null = all).
 */
export function assign(
  cells: Rgb[],
  cols: number,
  tiles: Tile[],
  opts: { radius: number; fixed?: Map<number, number>; allowed?: (cell: number) => number[] | null },
): number[] {
  const tileLab = tiles.map((t) => toLab(t.mean));
  const uses = new Array<number>(tiles.length).fill(0);
  const picks = new Array<number>(cells.length).fill(-1);
  const all = tiles.map((_, i) => i);
  for (const [cell, t] of opts.fixed ?? []) {
    picks[cell] = t;
    uses[t]++;
  }
  const rows = Math.ceil(cells.length / cols);
  for (let i = 0; i < cells.length; i++) {
    if (picks[i] !== -1) continue;
    const col = i % cols, row = Math.floor(i / cols);
    const near = new Set<string>();
    for (let r = Math.max(0, row - opts.radius); r <= Math.min(rows - 1, row + opts.radius); r++) {
      for (let c = Math.max(0, col - opts.radius); c <= Math.min(cols - 1, col + opts.radius); c++) {
        const p = picks[r * cols + c];
        if (p !== -1) near.add(tiles[p].group);
      }
    }
    const [L, A, B] = toLab(cells[i]);
    let best = -1, bestScore = Infinity, fallback = -1, fallbackScore = Infinity;
    for (const t of opts.allowed?.(i) ?? all) {
      const [l, a, b] = tileLab[t];
      const score = (L - l) ** 2 + (A - a) ** 2 + (B - b) ** 2 + USE_PENALTY * uses[t];
      if (score < fallbackScore) { fallback = t; fallbackScore = score; }
      if (score < bestScore && !near.has(tiles[t].group)) { best = t; bestScore = score; }
    }
    const pick = best !== -1 ? best : fallback;
    picks[i] = pick;
    if (pick !== -1) uses[pick]++;
  }
  return picks;
}

/** Bilinear sample of a tile at (u, v) in 0..1, channel c. */
function sample(t: Tile, u: number, v: number, c: number): number {
  const x = Math.min(t.side - 1, Math.max(0, u * t.side - 0.5));
  const y = Math.min(t.side - 1, Math.max(0, v * t.side - 0.5));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(t.side - 1, x0 + 1), y1 = Math.min(t.side - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const p = (xx: number, yy: number) => t.pixels[(yy * t.side + xx) * 3 + c];
  return (p(x0, y0) * (1 - fx) + p(x1, y0) * fx) * (1 - fy) + (p(x0, y1) * (1 - fx) + p(x1, y1) * fx) * fy;
}

/**
 * Draws the mosaic into `out` (RGB, same size as `target`: cols×rows cells of `tile` px). Each cell's tile is moved
 * `shift` of the way toward the cell's average colour (keeps the photo's detail), then mixed with the big picture's
 * own pixels at `overlay`, with a darker line `gap` px wide on the cell's top and left edges.
 */
export function compose(
  out: Uint8Array,
  target: Uint8Array,
  cols: number,
  rows: number,
  tile: number,
  picks: number[],
  tiles: Tile[],
  means: Rgb[],
  opts: { shift: number; overlay: number; gap: number },
): void {
  const width = cols * tile;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = r * cols + c;
      const t = tiles[picks[cell]];
      const mean = means[cell];
      for (let y = 0; y < tile; y++) {
        for (let x = 0; x < tile; x++) {
          const i = ((r * tile + y) * width + c * tile + x) * 3;
          const onGap = x < opts.gap || y < opts.gap;
          for (let ch = 0; ch < 3; ch++) {
            let v = t
              ? (t.side === tile ? t.pixels[(y * tile + x) * 3 + ch] : sample(t, (x + 0.5) / tile, (y + 0.5) / tile, ch)) +
                opts.shift * (mean[ch] - t.mean[ch])
              : mean[ch];
            v = v * (1 - opts.overlay) + target[i + ch] * opts.overlay;
            if (onGap) v *= GAP_DIM;
            out[i + ch] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
          }
        }
      }
    }
  }
}
