import { GUESS_AXIS_FACTOR } from "@/lib/histogram";

const pct = (v: number) => `${v.toFixed(2)}%`;

/** -1 (far too cheap) … 0 (exact) … 1 (far too expensive), on the same log scale as the after-guess chart. */
export function guessOffset(guess: number, price: number): number {
  if (!(guess > 0) || !(price > 0)) return 0;
  return Math.min(1, Math.max(-1, Math.log(guess / price) / Math.log(GUESS_AXIS_FACTOR)));
}

/** A small bar per car: the middle line is the real price, the dot is the guess. */
export function AccuracyBar({ offset }: { offset: number }) {
  const pos = 50 + offset * 50;
  return (
    <div className="accuracy-bar relative h-1.5 flex-1 rounded-full bg-mist" aria-hidden="true">
      <div className="absolute inset-y-0 rounded-full bg-indigo-600/30" style={{ left: pct(Math.min(pos, 50)), width: pct(Math.abs(pos - 50)) }} />
      <span className="absolute left-1/2 top-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink/60" />
      <span className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-indigo-600 ring-2 ring-white lg:size-3"
        style={{ left: pct(pos) }} />
    </div>
  );
}
