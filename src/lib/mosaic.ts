// Photomosaic for the start screen: many small photos that, seen from afar, form one big car picture.
// The big picture is drawn here with canvas paths (our own drawing, no rights issues); the small photos are
// today's listing photos. Each tile gets the photo whose brightness best matches its spot, then is tinted
// toward that spot's colour, the usual trick when there are only a few photos to choose from.

export const MOSAIC_COLS = 36;
export const MOSAIC_ROWS = 24;
/** The big picture is designed on a 360×240 board: 10 units per tile. */
const BOARD_W = 360;
const BOARD_H = 240;

/** Draws the big car (side view, facing right) to fill a w×h canvas. */
export function drawCar(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.save();
  ctx.scale(w / BOARD_W, h / BOARD_H);

  const sky = ctx.createLinearGradient(0, 0, 0, 200);
  sky.addColorStop(0, "#312e81");
  sky.addColorStop(1, "#6366f1");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  // Road.
  ctx.fillStyle = "#1e1b4b";
  ctx.fillRect(0, 212, BOARD_W, 28);
  ctx.fillStyle = "#a5b4fc";
  for (let x = 6; x < BOARD_W; x += 60) ctx.fillRect(x, 226, 30, 4);
  // Shadow under the car.
  ctx.fillStyle = "rgba(15,13,36,0.6)";
  ctx.beginPath();
  ctx.ellipse(182, 214, 160, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const yellow = "#facc15";
  // Cabin (roof and pillars).
  ctx.fillStyle = yellow;
  ctx.beginPath();
  ctx.moveTo(88, 146);
  ctx.lineTo(126, 94);
  ctx.quadraticCurveTo(134, 84, 150, 84);
  ctx.lineTo(236, 84);
  ctx.quadraticCurveTo(252, 84, 262, 96);
  ctx.lineTo(304, 146);
  ctx.closePath();
  ctx.fill();
  // Lower body, longer bonnet at the front (right).
  ctx.beginPath();
  ctx.moveTo(26, 194);
  ctx.lineTo(26, 158);
  ctx.quadraticCurveTo(28, 142, 50, 140);
  ctx.lineTo(300, 138);
  ctx.quadraticCurveTo(332, 140, 340, 160);
  ctx.lineTo(340, 194);
  ctx.closePath();
  ctx.fill();
  // Windows.
  ctx.fillStyle = "#1e1b4b";
  ctx.beginPath();
  ctx.moveTo(110, 140);
  ctx.lineTo(138, 100);
  ctx.lineTo(188, 100);
  ctx.lineTo(188, 140);
  ctx.closePath();
  ctx.moveTo(200, 100);
  ctx.lineTo(248, 100);
  ctx.lineTo(278, 140);
  ctx.lineTo(200, 140);
  ctx.closePath();
  ctx.fill();
  // Lights.
  ctx.fillStyle = "#fef9c3";
  ctx.fillRect(324, 152, 16, 12);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(26, 152, 8, 14);
  // Wheels: dark arch, tyre, light rim.
  for (const cx of [92, 270]) {
    ctx.fillStyle = "#1e1b4b";
    ctx.beginPath();
    ctx.arc(cx, 192, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0b0a1f";
    ctx.beginPath();
    ctx.arc(cx, 194, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e5e7eb";
    ctx.beginPath();
    ctx.arc(cx, 194, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export type Rgb = [number, number, number];

/** Perceived brightness 0..1. */
export function luminance([r, g, b]: Rgb): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/** Average colour of each tile of an RGBA image that is cols×rows tiles of `size` pixels each. */
export function tileColors(data: Uint8ClampedArray, cols: number, rows: number, size: number): Rgb[] {
  const width = cols * size;
  const out: Rgb[] = [];
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      let r = 0, g = 0, b = 0;
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const i = ((ty * size + y) * width + tx * size + x) * 4;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
      }
      const n = size * size;
      out.push([r / n, g / n, b / n]);
    }
  }
  return out;
}

/** Small repeatable pseudo-random numbers, so the mosaic looks the same on every render of the day. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * For each tile, the index of the photo to put there: one of the 3 photos closest in brightness to the tile's
 * spot (picked at random, so neighbours don't all repeat). Photos whose brightness is unknown (null) count as 0.5.
 */
export function assignPhotos(tileLums: number[], photoLums: (number | null)[], seed = 1): number[] {
  if (photoLums.length === 0) return tileLums.map(() => -1);
  const rand = rng(seed);
  const lums = photoLums.map((l) => l ?? 0.5);
  const pool = Math.min(3, lums.length);
  return tileLums.map((t) => {
    const nearest = lums.map((l, i) => ({ i, d: Math.abs(l - t) })).sort((a, b) => a.d - b.d).slice(0, pool);
    return nearest[Math.floor(rand() * pool)].i;
  });
}
