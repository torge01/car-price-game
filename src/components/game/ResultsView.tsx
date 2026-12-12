'use client';

import { HardModeTag } from "./CautionSign";
import type { CSSProperties } from "react";
import Link from "next/link";
import type { DayResults, Mode } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMultiplier } from "@/lib/format";
import { RankLine } from "./RankLine";
import { ShareButton } from "./ShareButton";
import { Countdown } from "./Countdown";
import { ScoreGauge } from "./results/ScoreGauge";
import { ScoreHill } from "./results/ScoreHill";
import { CarRows, rowTimeline } from "./results/CarRows";
import { Confetti } from "./results/Confetti";
import { DrumrollCue } from "./results/sounds";
import { useCountUp } from "./results/useCountUp";

// Dark results screen ("karne") from the owner's v0 design (branch v0/guess-screen-gearbox, Chat 12). Right after the
// last car (`celebrate`) it is a show: the cars land one by one, a drumroll, then the score card flashes in with its
// banter stamp, gauge and confetti. On a later visit everything shows at once. Phone: one column; desktop: two.
const DRUMROLL_MS = 1600;

/** Top 10% of the day's players get the "insider" stamp. Playing alone (no rank yet) counts as first. */
export function isTopTier(rank: number | null, players: number) {
  if (rank === null) return players <= 1;
  return rank <= Math.ceil(players * 0.1);
}

function StalledEngineIcon() {
  return (
    <svg viewBox="0 0 32 28" className="h-6 w-7 shrink-0" fill="none" aria-hidden="true">
      <path d="M11 6.5c-1.2-1.2 1.2-2.3 0-3.5M15.5 6.5c-1.2-1.2 1.2-2.3 0-3.5M20 6.5c-1.2-1.2 1.2-2.3 0-3.5"
        className="karne-steam stroke-night/55" strokeWidth={1.4} strokeLinecap="round" />
      <path d="M6 12h3V9.5h12V12h3l2.5-2.5H29v10h-2.5L24 17v4.5H9.5L6 18H3v-6z" className="fill-night/10 stroke-night" strokeWidth={1.5}
        strokeLinejoin="round" />
      <path d="M12 9.5V7.5h6v2" className="stroke-night" strokeWidth={1.5} strokeLinejoin="round" />
      <path d="M13.5 13l2.5 2.6-2.5 2.6M17.5 13l-2.5 2.6 2.5 2.6" className="stroke-night" strokeWidth={1.3} strokeLinecap="round" />
    </svg>
  );
}

function InsiderIcon() {
  return (
    <svg viewBox="0 0 30 28" className="h-6 w-7 shrink-0" fill="none" aria-hidden="true">
      <path d="M3 5.5h13.5l4 4v13.5H3z" className="fill-yellow-400/15 stroke-yellow-400" strokeWidth={1.5} strokeLinejoin="round" />
      <path d="M6.5 11h7M6.5 14.5h5" className="stroke-yellow-400" strokeWidth={1.4} strokeLinecap="round" />
      <circle cx={19} cy={17} r={5} className="fill-indigo-600 stroke-indigo-200" strokeWidth={1.6} />
      <path d="M22.6 20.6l4.4 4.4" className="stroke-indigo-200" strokeWidth={2} strokeLinecap="round" />
      <path d="M17.2 17l1.3 1.3 2.4-2.6" className="stroke-yellow-400" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ScoreCard({ results, revealAt, tag, past }: { results: DayResults; revealAt: number; tag?: string; past?: boolean }) {
  const { score, rank, players } = results;
  const top = isTopTier(rank, players);
  const shown = useCountUp(score, 1000, 1, revealAt + 150);
  return (
    <section aria-labelledby="karne-banter"
      className="karne-hero relative flex flex-col gap-3 rounded-3xl border border-hairline bg-panel px-4 pb-4 pt-3.5 lg:gap-5 lg:px-7 lg:pb-7 lg:pt-6">
      {/* Until the score reveals: "counting the cars" with three hopping dots. */}
      <div aria-hidden="true" className="karne-hero-wait pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 rounded-3xl">
        <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-indigo-300">{strings.dailyScore}</span>
        <span className="flex items-center gap-1.5">
          {[0, 1, 2].map((d) => (
            <span key={d} className="karne-wait-dot size-2 rounded-full bg-yellow-400" style={{ animationDelay: `${d * 160}ms` }} />
          ))}
        </span>
        <span className="text-xs text-indigo-300">{strings.countingCars}</span>
      </div>
      <h1 id="karne-banter"
        className={`karne-banter flex items-center gap-2 self-start rounded-[3px] py-1.5 pl-2.5 pr-3.5 font-black uppercase leading-none tracking-tight shadow-lg ${
          top
            ? "border border-yellow-400/60 bg-indigo-600 text-[14px] leading-tight text-yellow-400 shadow-indigo-600/40 lg:text-xl"
            : "bg-yellow-400 text-[19px] text-night shadow-yellow-400/20 lg:text-[28px]"}`}>
        {top ? <InsiderIcon /> : <StalledEngineIcon />}
        <span className="text-balance">{top ? strings.banterTop : strings.banterLow}</span>
      </h1>

      <div className="karne-hero-body flex items-end gap-3 lg:gap-6">
        <ScoreGauge score={score} className="w-[146px] lg:w-[230px]" />
        <div className="flex min-w-0 flex-col gap-1.5 pb-1 lg:gap-2.5">
          <p className="text-xs font-semibold text-indigo-300 lg:text-sm">
            {tag && <HardModeTag label={tag} small className="mr-2" />}
            {strings.dailyScore}
          </p>
          <p className="flex items-baseline text-[40px] font-bold leading-none tracking-tight tabular-nums text-indigo-100 lg:text-6xl">
            <span aria-hidden="true">
              <span className="mr-0.5 text-[0.6em] text-yellow-400">×</span>
              {shown.toFixed(2).replace(".", ",")}
            </span>
            <span className="sr-only">{formatMultiplier(score)}</span>
          </p>
          {rank !== null && (
            <RankLine n={players.toLocaleString("tr-TR")} rank={rank} pill template={past ? strings.archiveRankLine : undefined}
              className="self-start whitespace-nowrap rounded-full bg-yellow-400 px-2.5 py-1 text-xs font-semibold text-night lg:text-sm [&>b]:font-black" />
          )}
        </div>
      </div>
    </section>
  );
}

type ResultsProps = {
  date: string; results: DayResults; celebrate?: boolean;
  mode?: Mode;
  /** A zor set is live today (the page decides). The link shows on the regular results only. */
  zorOpen?: boolean;
  /** A past (archive) day: no countdown or zor link, the back button goes to the archive. */
  past?: boolean;
  /** With `past`: the results are the player's own on-day play, so they get the normal wording and share text. */
  onDay?: boolean;
};

export function ResultsView({ date, results, celebrate = false, mode = "regular", zorOpen = false, past = false, onDay = false }: ResultsProps) {
  const late = past && !onDay; // only a late play gets the "if you had played that day" wording
  const { players, histogram } = results;
  const cars = [...results.perCar].sort((a, b) => a.position - b.position);
  const rowsEndAt = celebrate ? rowTimeline(cars, true).endMs + 150 : 0;
  const heroAt = celebrate ? rowsEndAt + DRUMROLL_MS : 0;

  return (
    <div className="relative flex min-h-[calc(100dvh-var(--topbar-h))] flex-col overflow-hidden bg-night text-indigo-100"
      style={{ "--hero-delay": `${heroAt}ms` } as CSSProperties}>
      {celebrate && <Confetti />}
      {celebrate && <DrumrollCue startAt={rowsEndAt} duration={DRUMROLL_MS} />}

      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-2.5 px-4 pb-4 pt-3 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-8 lg:px-10 lg:py-8">
        <div className="contents lg:flex lg:min-h-0 lg:flex-col lg:gap-5">
          <div className="order-1">
            <ScoreCard results={results} revealAt={heroAt} tag={mode === "zor" ? strings.zorTag : undefined} past={late} />
          </div>
          <section aria-label={late ? strings.archiveChartLabel : strings.scoreChartLabel} style={{ "--chart-delay": `${heroAt + 250}ms` } as CSSProperties}
            className="order-2 flex min-h-[112px] flex-1 flex-col rounded-3xl border border-hairline bg-panel px-4 pb-2 pt-3 lg:max-h-[340px] lg:px-6 lg:py-5">
            <ScoreHill bins={histogram.bins} youPos={histogram.youPos} score={results.score} players={players} />
          </section>
          {!past && (
            <div className="order-4">
              <Countdown variant="night" />
            </div>
          )}
        </div>

        <div className="contents lg:flex lg:min-h-0 lg:flex-col lg:justify-between lg:gap-5">
          <div className="order-3">
            <CarRows cars={cars} show={celebrate} />
          </div>
          {!past && mode === "regular" && zorOpen && (
            <Link href="/zor" className="order-5 text-center text-base font-bold text-yellow-400 hover:underline">{strings.zorResultsLink}</Link>
          )}
          <div className="order-5 grid shrink-0 grid-cols-[1.4fr_1fr] gap-3">
            <ShareButton date={date} results={results} mode={mode} past={late}
              className="flex h-13 items-center justify-center gap-2 rounded-full bg-indigo-600 text-base font-semibold text-white shadow-lg shadow-indigo-600/40 transition hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-600/40" />
            <Link href={past ? "/gecmis" : "/"}
              className="flex h-13 items-center justify-center gap-2 rounded-full border border-white/15 bg-panel text-base font-semibold text-indigo-200 transition hover:bg-panel-raised focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-200/30">
              <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"
                strokeLinejoin="round" aria-hidden="true">
                <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />
              </svg>
              {past ? strings.archiveTitle : strings.anaSayfa}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
