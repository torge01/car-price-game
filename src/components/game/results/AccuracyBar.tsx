import { GUESS_AXIS_FACTOR } from "@/lib/histogram";

const pct = (v: number) => `${v.toFixed(2)}%`;

/** -1 (far too cheap) … 0 (exact) … 1 (far too expensive), on the same log scale as the after-guess chart. */
export function guessOffset(guess: number, price: number): number {
  if (!(guess > 0) || !(price > 0)) return 0;
  return Math.min(1, Math.max(-1, Math.log(guess / price) / Math.log(GUESS_AXIS_FACTOR)));
}

/** A small bar per car (dark look from the owner's v0 design): the middle tick is the real price, the dot the guess. */
export function AccuracyBar({ offset }: { offset: number }) {
  const pos = 50 + offset * 50;
  return (
    <span className="accuracy-bar relative block h-1 flex-1 rounded-full bg-indigo-200/10" aria-hidden="true">
      <span className={`karne-fill absolute top-0 h-1 bg-indigo-600 ${offset < 0 ? "origin-right" : "origin-left"}`}
        style={{ left: pct(Math.min(pos, 50)), width: pct(Math.abs(pos - 50)) }} />
      <span className="absolute -top-1 left-1/2 h-3 w-px bg-indigo-200/70" />
      <span className={`karne-dot absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-panel ${
        offset === 0 ? "bg-yellow-400" : "bg-indigo-200"}`} style={{ left: pct(pos) }} />
    </span>
  );
}
