import Link from "next/link";
import type { DayResults } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMiss, formatMultiplier } from "@/lib/format";
import { HILL_MIN_GUESSES } from "@/lib/hill";
import { scoreAxisTicks } from "@/lib/axis";
import { HillChart } from "./HillChart";
import { RankLine } from "./RankLine";
import { ShareButton } from "./ShareButton";
import { Countdown } from "./Countdown";

export function ResultsView({ date, results }: { date: string; results: DayResults }) {
  const { players, rank, histogram } = results;
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-6 lg:py-10">
      <div className="text-center">
        <div className="text-sm text-slate-500 lg:text-base">{strings.dailyScore}</div>
        <div className="my-1 text-4xl font-extrabold text-indigo-600 lg:text-6xl">{formatMultiplier(results.score)}</div>
        {rank !== null && <RankLine n={players.toLocaleString("tr-TR")} rank={rank} className="text-base lg:text-xl" />}
      </div>
      <Countdown className="mt-6" />
      {players > 1 && (
        <div className="mt-8">
          <HillChart
            bins={players >= HILL_MIN_GUESSES ? histogram.bins : null}
            dots={null}
            youPos={histogram.youPos}
            youLabel={`${strings.sen} ${formatMultiplier(results.score)}`}
            band={[0, histogram.youPos]}
            ticks={scoreAxisTicks()}
            best="left"
            leftHint={strings.betterHint}
            rightHint={strings.worseHint}
            caption={strings.bandCaptionDay}
            ariaLabel={strings.bandCaptionDay}
          />
        </div>
      )}
      <ul className="mt-6 text-sm lg:text-base">
        {[...results.perCar]
          .sort((a, b) => a.position - b.position)
          .map((c) => (
            <li key={c.position} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2">
              <span className="min-w-0 break-words">
                <span className="font-semibold text-slate-900">{c.position} · {c.title}</span>
                <span className="block text-xs text-slate-500 lg:text-sm">{formatMiss(c.guess, c.price)}</span>
              </span>
              <b className="shrink-0 text-slate-900">{formatMultiplier(c.multiplier)}</b>
            </li>
          ))}
      </ul>
      <div className="mt-6 flex flex-col gap-3">
        <ShareButton date={date} results={results} />
        <Link
          href="/"
          className="w-full rounded-xl border-2 border-indigo-600 py-3 text-center font-bold text-indigo-600 hover:bg-indigo-50 active:bg-indigo-100 lg:text-lg"
        >
          {strings.anaSayfa}
        </Link>
      </div>
    </div>
  );
}
