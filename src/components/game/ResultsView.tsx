'use client';

import type { CSSProperties } from "react";
import Link from "next/link";
import type { DayResults } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMiss, formatMultiplier } from "@/lib/format";
import { HILL_MIN_GUESSES } from "@/lib/hill";
import { RankLine } from "./RankLine";
import { ShareButton } from "./ShareButton";
import { Countdown } from "./Countdown";
import { ScoreGauge } from "./results/ScoreGauge";
import { ScoreHill } from "./results/ScoreHill";
import { AccuracyBar, guessOffset } from "./results/AccuracyBar";
import { Confetti } from "./results/Confetti";
import { useCountUp } from "./results/useCountUp";

// Layout and look from the owner's v0 design (Chat 8): white cards on a soft page, a score gauge, the countdown in
// digit tiles, the hill, and a small accuracy bar per car. Phone: one column that fits the screen; desktop: two columns.
const delay = (ms: number) => ({ "--delay": `${ms}ms` }) as CSSProperties;
const card = "fx-rise rounded-2xl bg-white shadow-soft lg:rounded-3xl";

export function ResultsView({ date, results, celebrate = false }: { date: string; results: DayResults; celebrate?: boolean }) {
  const { players, rank, histogram } = results;
  const shown = useCountUp(results.score);
  const cars = [...results.perCar].sort((a, b) => a.position - b.position);
  const best = cars.reduce((b, c) => (c.multiplier < b.multiplier ? c : b), cars[0]);

  return (
    <div className="flex min-h-[calc(100dvh-var(--topbar-h))] flex-col bg-page text-ink">
      {celebrate && <Confetti />}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-2 px-3 py-3 lg:grid lg:max-w-5xl lg:grid-cols-2 lg:gap-6 lg:px-8 lg:py-6">
        <section className="flex min-h-0 flex-1 flex-col gap-2 lg:gap-5" aria-label={strings.scoreSection}>
          <div className={`${card} flex items-center gap-3 rounded-3xl px-3 py-2.5 lg:flex-col lg:gap-0 lg:rounded-[32px] lg:px-5 lg:py-4 lg:text-center`}>
            <ScoreGauge value={shown} className="w-[118px] shrink-0 lg:w-full lg:max-w-[200px]" />
            <div className="flex min-w-0 flex-1 flex-col items-start lg:items-center">
              <p className="text-xs font-medium text-mist-ink lg:mt-1 lg:text-sm">{strings.dailyScore}</p>
              <p className="text-4xl font-bold leading-tight tracking-tighter text-indigo-600 tabular-nums lg:text-6xl">
                <span className="sr-only">{formatMultiplier(results.score)}</span>
                <span aria-hidden="true">{formatMultiplier(shown)}</span>
              </p>
              {rank !== null && (
                <RankLine n={players.toLocaleString("tr-TR")} rank={rank} pill
                  className="fx-pop mt-1 whitespace-nowrap rounded-full bg-yellow-400 px-2.5 py-0.5 text-xs font-medium text-ink lg:mt-2 lg:px-4 lg:py-1 lg:text-sm" />
              )}
            </div>
          </div>

          <Countdown variant="tiles" className="fx-rise" />

          {players > 1 && (
            <div className={`${card} flex min-h-40 flex-1 px-3 py-2.5 lg:px-5 lg:py-4`} style={delay(240)}>
              <ScoreHill bins={players >= HILL_MIN_GUESSES ? histogram.bins : null} youPos={histogram.youPos} score={results.score} players={players} />
            </div>
          )}
        </section>

        <section className="flex flex-col gap-2 lg:min-h-0 lg:gap-5" aria-label={strings.carsSection}>
          <ol className={`${card} flex flex-col divide-y divide-line px-1 py-0.5 lg:flex-1 lg:justify-around lg:px-2`} style={delay(320)}>
            {cars.map((c) => (
              <li key={c.position} className="flex items-center gap-2.5 px-2 py-1.5 lg:gap-3 lg:px-3 lg:py-4">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-mist text-[11px] font-bold text-indigo-600 tabular-nums lg:size-8 lg:text-sm">
                  {c.position}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-semibold leading-4 lg:text-base lg:leading-snug">{c.title}</p>
                  <div className="mt-1 flex items-center gap-2 lg:mt-2 lg:gap-3">
                    <span className="w-16 shrink-0 whitespace-nowrap text-[11px] leading-3 text-mist-ink lg:w-[4.5rem] lg:text-sm lg:leading-5">
                      {formatMiss(c.guess, c.price)}
                    </span>
                    <AccuracyBar offset={guessOffset(c.guess, c.price)} />
                  </div>
                </div>
                <b className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums lg:px-2.5 lg:py-1 lg:text-sm ${
                  c === best ? "bg-yellow-400 text-ink" : "bg-mist text-indigo-600"}`}>
                  {formatMultiplier(c.multiplier)}
                </b>
              </li>
            ))}
          </ol>

          <div className="fx-rise grid grid-cols-[1.4fr_1fr] gap-2 lg:gap-3" style={delay(400)}>
            <ShareButton date={date} results={results}
              className="flex h-11 items-center justify-center gap-2 rounded-full bg-indigo-600 text-sm font-semibold text-white shadow-lg shadow-indigo-600/30 transition hover:brightness-110 active:scale-[0.98] lg:h-14 lg:text-base" />
            <Link href="/"
              className="flex h-11 items-center justify-center gap-2 rounded-full border border-line bg-white text-sm font-semibold shadow-soft transition hover:bg-mist active:scale-[0.98] lg:h-14 lg:text-base">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"
                strokeLinejoin="round" aria-hidden="true">
                <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
              </svg>
              {strings.anaSayfa}
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
