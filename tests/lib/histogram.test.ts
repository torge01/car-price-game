import { describe, it, expect } from 'vitest';
import {
  GUESS_BINS, SCORE_BINS, DOTS_THRESHOLD, SCORE_AXIS_MAX, GUESS_AXIS_FACTOR,
  guessPosition, scorePosition, binCounts, buildGuessHistogram,
} from '@/lib/histogram';

describe('histogram', () => {
  it('exposes constants', () => {
    expect([GUESS_BINS, SCORE_BINS, DOTS_THRESHOLD, SCORE_AXIS_MAX, GUESS_AXIS_FACTOR]).toEqual([40, 30, 20, 3, 3]);
  });

  it('guessPosition is log-scaled over ÷3…×3 and clamped', () => {
    expect(guessPosition(100, 100)).toBe(0.5);
    expect(guessPosition(300, 100)).toBeCloseTo(1, 12);
    expect(guessPosition(1000, 100)).toBe(1);
    expect(guessPosition(100 / 3, 100)).toBeCloseTo(0, 12);
    expect(guessPosition(10, 100)).toBe(0);
    expect(guessPosition(150, 100)).toBeCloseTo(0.5 + Math.log10(1.5) / Math.log10(3) / 2);
  });

  it('guessPosition never returns NaN for bad input', () => {
    expect(guessPosition(0, 100)).toBe(0);
    expect(guessPosition(-5, 100)).toBe(0);
    expect(guessPosition(Infinity, 100)).toBe(1);
    expect(guessPosition(NaN, 100)).toBe(0.5);
    expect(guessPosition(100, 0)).toBe(0.5);
    expect(guessPosition(100, NaN)).toBe(0.5);
  });

  it('scorePosition over ×1…×3', () => {
    expect(scorePosition(1)).toBe(0);
    expect(scorePosition(3)).toBeCloseTo(1, 12);
    expect(scorePosition(6)).toBe(1);
    expect(scorePosition(Math.sqrt(3))).toBeCloseTo(0.5);
    expect(scorePosition(50)).toBe(1);
    expect(scorePosition(0.5)).toBe(0);
    expect(scorePosition(NaN)).toBe(0);
    expect(scorePosition(0)).toBe(0);
    expect(scorePosition(-1)).toBe(0);
    expect(scorePosition(-Infinity)).toBe(0);
    expect(scorePosition(Infinity)).toBe(1);
  });

  it('binCounts', () => {
    expect(binCounts([0, 0.5, 1, 1], GUESS_BINS)).toEqual([1, ...Array(GUESS_BINS / 2 - 1).fill(0), 1, ...Array(GUESS_BINS / 2 - 2).fill(0), 2]);
  });

  it('binCounts clamps non-finite positions so the sum equals the input length', () => {
    const bins = binCounts([NaN, Infinity, -Infinity], GUESS_BINS);
    expect(bins).toHaveLength(GUESS_BINS);
    expect(Object.keys(bins)).toHaveLength(GUESS_BINS);
    expect(bins[0]).toBe(2);
    expect(bins[GUESS_BINS - 1]).toBe(1);
  });

  it('buildGuessHistogram shows dots under threshold', () => {
    const h = buildGuessHistogram([100, 200, 50], 100, 200);
    expect(h.total).toBe(3);
    expect(h.dots).toHaveLength(3);
    expect(h.youPos).toBeCloseTo(guessPosition(200, 100));
    expect(h.bins).toHaveLength(GUESS_BINS);
  });

  it('buildGuessHistogram hides dots at threshold', () => {
    const many = buildGuessHistogram(Array(25).fill(100), 100, 100);
    expect(many.dots).toBeNull();
    expect(many.bins.reduce((a, b) => a + b)).toBe(25);
    expect(many.bins.some(Number.isNaN)).toBe(false);
  });

  it('buildGuessHistogram clamps invalid guesses to edges instead of NaN', () => {
    const h = buildGuessHistogram([0, -1, Infinity, NaN], 100, 0);
    expect(h.total).toBe(4);
    expect(h.bins.reduce((a, b) => a + b)).toBe(4);
    expect(h.bins.some(Number.isNaN)).toBe(false);
    expect(h.dots!.every(Number.isFinite)).toBe(true);
    expect(h.youPos).toBe(0);
  });
});
