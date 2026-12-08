/** Error factor of a guess: always >= 1, symmetric (2x too high == 2x too low). */
export function multiplier(guess: number, answer: number): number {
  if (!(guess > 0) || !(answer > 0)) {
    throw new Error("guess and answer must be positive numbers");
  }
  return Math.max(guess / answer, answer / guess);
}

/** Geometric mean of the day's multipliers. Lower is better. */
export function dailyScore(multipliers: number[]): number {
  if (multipliers.length === 0) throw new Error("at least one multiplier is required");
  const logSum = multipliers.reduce((sum, m) => sum + Math.log(m), 0);
  return Math.exp(logSum / multipliers.length);
}

/** Integer percentage of other players whose score is strictly worse; null if no others. */
export function betterThanPct(mine: number, others: number[]): number | null {
  if (others.length === 0) return null;
  const worse = others.filter((o) => o > mine).length;
  return Math.round((worse / others.length) * 100);
}
