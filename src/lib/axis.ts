// Labelled marks for the hill charts' bottom axis.
import type { AxisTick } from "@/components/game/HillChart";
import { strings } from "@/lib/strings";
import { formatShortTL } from "@/lib/format";
import { SCORE_AXIS_MAX, guessPosition, scorePosition } from "@/lib/histogram";

/**
 * After a guess: half the price, the answer, double the price. The axis runs further (÷GUESS_AXIS_FACTOR..×GUESS_AXIS_FACTOR),
 * but labels at its ends crowd the half/double labels on a phone; the ucuz/pahalı hints mark the ends instead.
 */
export function guessAxisTicks(price: number): AxisTick[] {
  return [1 / 2, 1, 2].map((k) =>
    k === 1
      ? { pos: 0.5, label: strings.cevapLabel, strong: true }
      : { pos: guessPosition(price * k, price), label: formatShortTL(price * k) },
  );
}

/** Daily score: ×1 (perfect) .. ×SCORE_AXIS_MAX and beyond. */
export function scoreAxisTicks(): AxisTick[] {
  return [1, 1.5, 2, SCORE_AXIS_MAX].map((m) => ({
    pos: scorePosition(m),
    label: m === SCORE_AXIS_MAX ? `×${m}+` : `×${String(m).replace(".", ",")}`,
    strong: m === 1,
  }));
}
