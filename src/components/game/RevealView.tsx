'use client';

import type { CarReveal } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMiss, formatMultiplier, formatThousands, formatTL } from "@/lib/format";
import { RankLine } from "./RankLine";
import { PriceHill } from "./reveal/PriceHill";
import { useCountUp } from "./results/useCountUp";

type Props = {
  reveal: CarReveal;
  isLast: boolean;
  onNext: () => void;
};

/** How close the guess was, as 1–3 signal bars: within 5% → 3, within 25% → 2, further → 1. */
export function closeness(multiplier: number): 1 | 2 | 3 {
  return multiplier <= 1.05 ? 3 : multiplier <= 1.25 ? 2 : 1;
}

// Layout and look from the owner's v0 design (Chat 9): the price counts from your guess to the real price, a signal-bar
// score chip, the guess spread with "N kişi" closer than you, and a pill button. Fits one phone screen.
export function RevealView({ reveal, isLast, onNext }: Props) {
  const { price, guess, multiplier, histogram, rank } = reveal;
  const { total } = histogram;
  const shown = useCountUp(price, 800, guess);
  const strength = closeness(multiplier);
  return (
    <div className="flex min-h-[calc(100dvh-var(--topbar-h))] flex-col bg-page text-ink">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-3 px-3 py-3 sm:gap-4 sm:px-6">
        <section className="fx-rise rounded-3xl bg-white p-4 shadow-soft sm:p-6" aria-label={strings.scoreAndPrice}>
          <div className="flex items-center justify-between">
            <h1 className="font-semibold text-mist-ink">{strings.priceLabel}</h1>
            <span className="fx-pop inline-flex items-center gap-2 rounded-full bg-yellow-400 px-3 py-1 text-sm font-bold">
              <span aria-hidden="true" className="flex h-3.5 items-end gap-0.5">
                {[1, 2, 3].map((i) => (
                  <i key={i} className={`signal w-1 rounded-sm bg-ink ${i > strength ? "opacity-20" : ""}`} style={{ height: `${i * 30}%` }} />
                ))}
              </span>
              {formatMultiplier(multiplier)}
            </span>
          </div>
          <p className="my-3 text-[clamp(32px,10vw,56px)] font-bold leading-none tracking-tight text-indigo-600 tabular-nums">
            <span className="sr-only">{formatTL(price)}</span>
            <span aria-hidden="true">{formatThousands(shown)} <small className="text-[.52em]">{strings.currencyTL}</small></span>
          </p>
          <p className="border-t border-line pt-3 text-sm text-mist-ink">
            {strings.yourGuess}: <b className="text-ink">{formatTL(guess)}</b> · {formatMiss(guess, price, strings.exactHitLong)}
          </p>
        </section>

        {total >= 1 && (
          <PriceHill price={price} guess={guess} bins={histogram.bins} dots={histogram.dots} youPos={histogram.youPos} total={total} rank={rank} />
        )}
        {total > 1 && rank !== null && (
          <RankLine n={total.toLocaleString("tr-TR")} rank={rank} pill
            className="text-center text-sm font-semibold [&>b]:ml-1 [&>b]:mr-0.5 [&>b]:inline-block [&>b]:rounded-md [&>b]:bg-ink [&>b]:px-2 [&>b]:py-1 [&>b]:text-white [&>b]:tabular-nums" />
        )}

        <button
          type="button"
          onClick={onNext}
          className="flex min-h-12 w-full items-center justify-center rounded-full bg-indigo-600 px-4 font-bold text-white shadow-soft hover:brightness-110 active:scale-[0.98] lg:text-lg"
        >
          {isLast ? strings.seeResult : strings.sonrakiAraba}
        </button>
      </div>
    </div>
  );
}
