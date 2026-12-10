// Pure helpers for the hill chart: smoothing the guess bins into a hill and turning it into an SVG path.

const SIGMA = 1.5;

/**
 * How widely to smooth, in bins. The curve is always shown (owner, Chat 10), so with only a few guesses each one is
 * spread wider: one guess becomes a soft bell instead of a spike. From about 16 guesses on it is the normal 1.5.
 */
export function sigmaFor(count: number): number {
  return Math.max(SIGMA, 6 / Math.sqrt(Math.max(1, count)));
}

/** Gaussian-smooth the bins (edges are renormalised so they don't dip), then scale so the tallest is 1. */
export function smoothBins(bins: number[], sigma = SIGMA): number[] {
  const n = bins.length;
  if (n === 0) return [];
  const radius = Math.ceil(3 * sigma);
  const kernel: number[] = [];
  for (let k = -radius; k <= radius; k++) kernel.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  const out = bins.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (let k = -radius; k <= radius; k++) {
      const j = i + k;
      if (j < 0 || j >= n) continue;
      const w = kernel[k + radius];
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
