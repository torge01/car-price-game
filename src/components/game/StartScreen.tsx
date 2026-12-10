'use client';

import Link from "next/link";
import type { TodayState } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMultiplier, formatTurkishDate } from "@/lib/format";
import { RankLine } from "./RankLine";
import { ShareButton } from "./ShareButton";
import { Countdown } from "./Countdown";

const primary =
  "w-full rounded-xl bg-indigo-600 py-3.5 text-center text-lg font-bold text-white hover:bg-indigo-700 active:bg-indigo-700 lg:w-72 lg:text-xl";

export function StartScreen({ state }: { state: TodayState }) {
  const name = <h1 className="text-3xl font-black tracking-tight lg:text-5xl">{strings.appName}</h1>;
  let body: React.ReactNode;

  if (state.status !== "live") {
    body = (
      <>
        {name}
        <p className="text-slate-500 lg:text-xl">{strings.yakinda}</p>
      </>
    );
  } else {
    const date = formatTurkishDate(state.date);
    const total = state.cars.length;
    const done = state.reveals.filter((r) => state.cars.some((c) => c.id === r.carId)).length;
    const results = state.results;
    if (results) {
      body = (
        <>
          {name}
          <p className="text-slate-500 lg:text-lg">{date}</p>
          <div className="mt-2 text-sm text-slate-500 lg:text-base">{strings.dailyScore}</div>
          <div className="text-5xl font-extrabold leading-none text-indigo-600 lg:text-7xl">{formatMultiplier(results.score)}</div>
          {results.rank !== null && (
            <RankLine n={results.players.toLocaleString("tr-TR")} rank={results.rank} className="text-base lg:text-xl" />
          )}
          <Countdown className="mt-3 lg:w-96" />
          <div className="mt-3 flex w-full flex-col gap-3 lg:w-72">
            <ShareButton date={state.date} results={results} />
            <Link
              href="/oyna"
              className="w-full rounded-xl border-2 border-indigo-600 py-3 text-center font-bold text-indigo-600 hover:bg-indigo-50 active:bg-indigo-100 lg:text-lg"
            >
              {strings.sonuclariGor}
            </Link>
          </div>
        </>
      );
    } else if (done > 0) {
      body = (
        <>
          {name}
          <p className="text-slate-500 lg:text-lg">{date}</p>
          <div className="flex justify-center gap-1.5" aria-hidden="true">
            {Array.from({ length: total }, (_, i) => (
              <i key={i} className={`block h-2.5 w-2.5 rounded-full ${i < done ? "bg-indigo-600" : "bg-slate-200"}`} />
            ))}
          </div>
          <p className="text-sm text-slate-500 lg:text-base">
            {strings.progressLine.replace("{done}", String(done)).replace("{total}", String(total))}
          </p>
          <Link href="/oyna" className={`mt-3 ${primary}`}>{strings.devamEt}</Link>
        </>
      );
    } else {
      body = (
        <>
          {name}
          <p className="text-slate-500 lg:text-lg">{`${date} · ${strings.readyLine}`}</p>
          <ul className="my-2 flex flex-col gap-1 text-slate-700 lg:flex-row lg:gap-8 lg:text-lg">
            {strings.howTo.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <Link href="/oyna" className={`mt-3 ${primary}`}>{strings.basla}</Link>
        </>
      );
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-white px-6 py-10 text-center text-slate-900">
      <div className="flex w-full max-w-sm flex-col items-center gap-2.5 lg:max-w-4xl lg:gap-4">{body}</div>
    </div>
  );
}
