'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import type { TodayState } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMultiplier, formatTurkishDate } from "@/lib/format";
import { RankLine } from "./RankLine";
import { ShareButton } from "./ShareButton";
import { Countdown } from "./Countdown";
import { CarMosaic } from "./start/CarMosaic";

// Texts and buttons from the owner's v0 design (Chat 11), on a card over a full-screen photomosaic of a car made of
// listing photos (made once a day on the server, see src/server/mosaic/).
const pill =
  "flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-bold transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-600/30 sm:text-base";
const primary = `${pill} bg-indigo-600 text-white shadow-lg shadow-indigo-600/30 hover:bg-indigo-700`;
const secondary = `${pill} bg-white text-ink shadow-soft hover:bg-mist`;

/** If the background never reports back, the card shows anyway after this long. */
const CARD_FALLBACK_MS = 5000;

export function StartScreen({ state }: { state: TodayState }) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setShown(true), CARD_FALLBACK_MS);
    return () => clearTimeout(t);
  }, []);
  let subtitle: string;
  let body: React.ReactNode = null;

  if (state.status !== "live") {
    subtitle = strings.yakinda;
  } else {
    const date = formatTurkishDate(state.date);
    const total = state.cars.length;
    const done = state.reveals.filter((r) => state.cars.some((c) => c.id === r.carId)).length;
    const results = state.results;
    subtitle = results || done > 0 ? date : `${date} · ${strings.readyLine}`;
    if (results) {
      body = (
        <>
          <div className="flex w-full flex-col items-center gap-3">
            <div className="flex flex-col items-center">
              <p className="text-sm text-mist-ink">{strings.dailyScore}</p>
              <p className="text-5xl font-bold leading-none tracking-tight text-indigo-600">{formatMultiplier(results.score)}</p>
              {results.rank !== null && (
                <RankLine n={results.players.toLocaleString("tr-TR")} rank={results.rank} pill
                  className="mt-2 rounded-full bg-yellow-400 px-3 py-0.5 text-sm text-ink" />
              )}
            </div>
            <div className="h-px w-full bg-line" />
            <Countdown variant="stacked" />
          </div>
          <div className="grid w-full grid-cols-2 gap-3">
            <ShareButton date={state.date} results={results} className={primary} />
            <Link href="/oyna" className={secondary}>{strings.sonuclariGor}</Link>
          </div>
        </>
      );
    } else if (done > 0) {
      body = (
        <>
          <div className="flex flex-col items-center gap-2">
            <div className="flex gap-2" aria-hidden="true">
              {Array.from({ length: total }, (_, i) => (
                <i key={i} className={`block size-3 rounded-full ${i < done ? "bg-indigo-600" : i === done ? "bg-yellow-400" : "bg-indigo-600/15"}`} />
              ))}
            </div>
            <p className="font-bold">
              {strings.progressLine.replace("{done}", String(done)).replace("{total}", String(total))}
            </p>
          </div>
          <Link href="/oyna" className={primary}>{strings.devamEt}</Link>
        </>
      );
    } else {
      body = (
        <>
          <ul className="flex flex-col gap-1.5 text-base leading-relaxed">
            {strings.howTo.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <Link href="/oyna" className={primary}>{strings.basla}</Link>
        </>
      );
    }
  }

  return (
    <div className="relative min-h-dvh bg-ink text-ink">
      <CarMosaic mosaic={state.status === "live" ? state.mosaic : null} date={state.date} onDone={() => setShown(true)} />
      {/* The card arrives as the zoom-out ends; the top part of the screen stays free for the car. */}
      <div className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-end px-4 pb-4 pt-[42dvh] sm:pb-8">
        <section className={`${shown ? "fx-rise" : "opacity-0"} flex flex-col items-center gap-4 rounded-3xl bg-white/90 p-5 text-center shadow-2xl backdrop-blur-md`}>
          <header className="flex flex-col items-center gap-1">
            <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-5xl">{strings.appName}</h1>
            <p className="text-mist-ink">{subtitle}</p>
          </header>
          {body}
        </section>
      </div>
    </div>
  );
}
