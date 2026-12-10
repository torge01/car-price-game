// Pure helpers for the hill chart: smoothing the guess bins into a hill and turning it into an SVG path.

/** Under this many guesses/players there is no hill, only dots. */
export const HILL_MIN_GUESSES = 10;

const SIGMA = 1.5;
const RADIUS = 4;

/** Gaussian-smooth the bins (edges are renormalised so they don't dip), then scale so the tallest is 1. */
export function smoothBins(bins: number[]): number[] {
  const n = bins.length;
  if (n === 0) return [];
  const kernel: number[] = [];
  for (let k = -RADIUS; k <= RADIUS; k++) kernel.push(Math.exp(-(k * k) / (2 * SIGMA * SIGMA)));
  const out = bins.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (let k = -RADIUS; k <= RADIUS; k++) {
      const j = i + k;
      if (j < 0 || j >= n) continue;
      const w = kernel[k + RADIUS];
      sum += bins[j] * w;
      weight += w;
    }
    return sum / weight;
  });
  const max = Math.max(...out);
  if (!(max > 0)) return out.map(() => 0);
  return out.map((v) => v / max);
}

const r1 = (v: number) => String(Math.round(v * 10) / 10);

/** Closed SVG path: up from the base line through each bin centre, back down to the base line. */
export function hillPath(heights: number[], width: number, baseY: number, height: number): string {
  const n = heights.length;
  const pts = heights.map((h, i) => `L${r1(((i + 0.5) / n) * width)},${r1(baseY - h * height)}`);
  return [`M0,${r1(baseY)}`, ...pts, `L${r1(width)},${r1(baseY)} Z`].join(" ");
}

/** The slice around the answer (at 0.5) that is closer than you. Symmetric because the axis is a multiplier. */
export function closerBand(youPos: number): [number, number] {
  const mirror = 1 - youPos;
  return [Math.min(youPos, mirror), Math.max(youPos, mirror)];
}
