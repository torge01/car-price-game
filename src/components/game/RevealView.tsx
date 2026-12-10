import type { CarReveal } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMiss, formatMultiplier, formatShortTL, formatTL } from "@/lib/format";
import { guessAxisTicks } from "@/lib/axis";
import { HILL_MIN_GUESSES, closerBand } from "@/lib/hill";
import { HillChart } from "./HillChart";
import { RankLine } from "./RankLine";

type Props = {
  reveal: CarReveal;
  isLast: boolean;
  onNext: () => void;
};

export function RevealView({ reveal, isLast, onNext }: Props) {
  const { price, guess, multiplier, histogram, rank } = reveal;
  const { total, youPos } = histogram;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 lg:py-10">
      <div className="text-center">
        <div className="text-sm text-slate-500 lg:text-base">{strings.priceLabel}</div>
        <div className="my-1 text-3xl font-extrabold text-slate-900 lg:text-5xl">{formatTL(price)}</div>
        <div className="text-sm text-slate-500 lg:text-lg">
          {strings.yourGuess}: {formatTL(guess)} · {formatMiss(guess, price)}
        </div>
        <div className="mt-3">
          <span className="inline-block rounded-xl bg-indigo-50 px-3 py-1 text-xl font-extrabold text-indigo-600 lg:text-2xl">
            {formatMultiplier(multiplier)}
          </span>
        </div>
      </div>
      {total > 1 && (
        <div className="mt-6">
          <HillChart
            bins={total >= HILL_MIN_GUESSES ? histogram.bins : null}
            dots={histogram.dots}
            youPos={youPos}
            youLabel={`${strings.sen} · ${formatShortTL(guess)}`}
            answerPos={0.5}
            band={closerBand(youPos)}
            ticks={guessAxisTicks(price)}
            best="center"
            leftHint={strings.cheap}
            rightHint={strings.expensive}
            caption={strings.bandCaptionCar}
            ariaLabel={strings.bandCaptionCar}
          />
          {rank !== null && <RankLine n={total.toLocaleString("tr-TR")} rank={rank} className="mt-4 text-center text-lg lg:text-xl" />}
        </div>
      )}
      <button
        type="button"
        onClick={onNext}
        className="mt-6 w-full rounded-xl bg-indigo-600 py-3 font-bold text-white hover:bg-indigo-700 active:bg-indigo-700 lg:text-lg"
      >
        {isLast ? strings.seeResult : strings.sonrakiAraba}
      </button>
    </div>
  );
}
