import type { GuessHistogram } from './types';

export const GUESS_AXIS_FACTOR = 3;
export const GUESS_BINS = 40;
export const SCORE_AXIS_MAX = 3;
export const SCORE_BINS = 30;
export const DOTS_THRESHOLD = 20;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Position 0..1 on a log axis spanning answer/GUESS_AXIS_FACTOR .. answer*GUESS_AXIS_FACTOR (0.5 = answer).
 * Never returns NaN: guess <= 0 -> 0 (low edge), +Infinity -> 1 (high edge),
 * NaN guess or invalid (non-positive/non-finite) answer -> 0.5 (centre).
 */
export function guessPosition(guess: number, answer: number): number {
  if (!Number.isFinite(answer) || answer <= 0 || Number.isNaN(guess)) return 0.5;
  if (guess <= 0) return 0;
  if (guess === Infinity) return 1;
  return (clamp(Math.log10(guess / answer) / Math.log10(GUESS_AXIS_FACTOR), -1, 1) + 1) / 2;
}

/**
 * Position 0..1 of a daily score (multiplier) on a log axis ×1 .. ×SCORE_AXIS_MAX.
 * Never returns NaN: NaN, zero, negative and -Infinity scores -> 0; scores >= SCORE_AXIS_MAX
 * (including +Infinity) -> 1.
 */
export function scorePosition(score: number): number {
  if (!(score > 0)) return 0;
  return clamp(Math.log(score) / Math.log(SCORE_AXIS_MAX), 0, 1);
}

export function binCounts(positions: number[], binCount: number): number[] {
  const bins = Array<number>(binCount).fill(0);
  for (const p of positions) {
    // NaN -> bin 0; +/-Infinity clamp to the edge bins, so the sum always equals positions.length.
    const idx = Number.isNaN(p) ? 0 : clamp(Math.floor(p * binCount), 0, binCount - 1);
    bins[idx]++;
  }
  return bins;
}

/** `guesses` is all stored guesses for the car, already including the player's own. */
export function buildGuessHistogram(guesses: number[], answer: number, yourGuess: number): GuessHistogram {
  const positions = guesses.map((g) => guessPosition(g, answer));
  return {
    bins: binCounts(positions, GUESS_BINS),
    dots: guesses.length < DOTS_THRESHOLD ? positions : null,
    youPos: guessPosition(yourGuess, answer),
    total: guesses.length,
  };
}
