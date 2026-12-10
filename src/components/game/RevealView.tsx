import type { CarReveal } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMultiplier, formatShortTL, formatTL } from "@/lib/format";
import { Histogram } from "./Histogram";

type Props = {
  reveal: CarReveal;
  runningScore: number;
  isLast: boolean;
  onNext: () => void;
};

export function RevealView({ reveal, runningScore, isLast, onNext }: Props) {
  const { price, guess, multiplier, histogram, rank } = reveal;
  return (
    <div>
      <div className="px-4 py-3.5 text-center">
        <div className="text-[13px] text-neutral-500">{strings.priceLabel}</div>
        <div className="my-0.5 text-[26px] font-extrabold">{formatTL(price)}</div>
        <div className="text-[13px] text-neutral-500">
          {strings.yourGuess}: {formatTL(guess)}
        </div>
        <div className="mt-2">
          <span className="inline-block rounded-[10px] bg-green-50 px-3 py-1 text-lg font-extrabold text-green-700">
            {formatMultiplier(multiplier)}
          </span>
        </div>
      </div>
      <Histogram
        title={strings.herkesNasil}
        bins={histogram.bins}
        dots={histogram.dots}
        youPos={histogram.youPos}
        answerPos={0.5}
        leftLabel={formatShortTL(price / 10)}
        centerLabel={formatShortTL(price)}
        centerSubLabel={strings.cevap}
        rightLabel={formatShortTL(price * 10)}
      />
      <div className="flex justify-around px-4 py-3 text-center text-xs text-neutral-500">
        {rank !== null && (
          <div>
            <b className="block text-lg text-neutral-900">
              {strings.rankLine.replace("{n}", String(histogram.total)).replace("{rank}", String(rank))}
            </b>
          </div>
        )}
        <div>
          <b className="block text-lg text-neutral-900">{formatMultiplier(runningScore)}</b>
          {strings.average}
        </div>
      </div>
      <div className="px-4 pb-4">
        <button
          type="button"
          onClick={onNext}
          className="w-full rounded-xl bg-green-600 py-3 font-bold text-white"
        >
          {isLast ? strings.seeResult : strings.sonrakiAraba}
        </button>
      </div>
    </div>
  );
}
