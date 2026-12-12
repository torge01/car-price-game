'use client';

import { useEffect, useState } from "react";
import Link from "next/link";
import type { TodayState } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatDotDate, formatMultiplier, raceNumber } from "@/lib/format";
import { RankLine } from "./RankLine";
import { ShareButton } from "./ShareButton";
import { Countdown } from "./Countdown";
import type { ZorDoor } from "@/lib/zorDoor";
import { CarMosaic } from "./start/CarMosaic";
import { CalendarSign } from "./CalendarSign";
import { CautionSign } from "./CautionSign";

// Texts and buttons from the owner's v0 design (Chat 11), laid out like a poster over a full-screen photomosaic of a
// car made of listing photos (made once a day on the server, see src/server/mosaic/): title at the top, car in the
// middle, how-to and buttons at the bottom, on soft dark fades instead of a card.
const pill =
  "flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-bold transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-yellow-400/40 sm:text-base";
const primary = `${pill} bg-yellow-400 text-ink shadow-lg shadow-black/30 hover:bg-yellow-300`;
const secondary = `${pill} bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-sm hover:bg-white/25`;

/** If the background never reports back, the title and buttons show anyway after this long. */
const CARD_FALLBACK_MS = 5000;

const door = "flex h-10 w-full items-center justify-center gap-2 whitespace-nowrap rounded-full px-3 text-sm transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-yellow-400/40";

/** The second door under the main game: the photo-only Zor mod, red with a caution sign in its corner. */
function ZorDoorRow({ zor }: { zor: ZorDoor }) {
  if (zor.status === "none") {
    return <p className={`${door} text-indigo-200/60`}>{strings.zorNone}</p>;
  }
  const right =
    zor.status === "finished" ? formatMultiplier(zor.score)
    : zor.status === "progress" ? `${zor.done} / ${zor.total}`
    : null; // Not started: the title alone, to make players curious (owner, Chat 13).
  return (
    <Link href="/zor" className={`relative ${door} bg-red-600 text-white shadow-lg shadow-black/30 hover:bg-red-500`}>
      <CautionSign className="absolute -left-1.5 -top-3.5 size-8 -rotate-12 drop-shadow" />
      <span className="font-bold">{strings.zorDoorTitle}</span>
      {right && <span className={zor.status === "finished" ? "font-bold text-yellow-300" : "text-red-100"}>{right}</span>}
    </Link>
  );
}

/** The third door: the last 30 days. Loki green with a calendar sign in its corner, like the Zor door's caution sign. */
function ArchiveDoorRow() {
  return (
    <Link href="/gecmis" className={`relative ${door} bg-loki text-white shadow-lg shadow-black/30 hover:bg-loki-light`}>
      <CalendarSign className="absolute -left-1.5 -top-3.5 size-8 -rotate-12 drop-shadow" />
      <span className="font-bold">{strings.archiveTitle}</span>
    </Link>
  );
}

export function StartScreen({ state, zor }: { state: TodayState; zor: ZorDoor }) {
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
    // "12.12.2026 · Yarış #03"
    const date = `${formatDotDate(state.date)} · ${strings.race} ${raceNumber(state.date)}`;
    const total = state.cars.length;
    const done = state.reveals.filter((r) => state.cars.some((c) => c.id === r.carId)).length;
    const results = state.results;
    subtitle = results || done > 0 ? date : `${date} · ${strings.readyLine}`;
    if (results) {
      body = (
        <>
          <div className="flex w-full flex-col items-center gap-3">
            <div className="flex flex-col items-center">
              <p className="text-sm text-indigo-100">{strings.dailyScore}</p>
              <p className="text-5xl font-bold leading-none tracking-tight text-yellow-400">{formatMultiplier(results.score)}</p>
              {results.rank !== null && (
                <RankLine n={results.players.toLocaleString("tr-TR")} rank={results.rank} pill
                  className="mt-2 rounded-full bg-yellow-400 px-3 py-0.5 text-sm text-ink" />
              )}
            </div>
            <Countdown variant="poster" className="mt-2" />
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
                <i key={i} className={`block size-3 rounded-full ${i < done ? "bg-white" : i === done ? "bg-yellow-400" : "bg-white/25"}`} />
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
          <ul className="flex flex-col gap-1.5 text-base leading-relaxed [text-shadow:0_1px_3px_rgb(0_0_0/0.6)]">
            {strings.howTo.map((line) => <li key={line}>{line}</li>)}
          </ul>
          <Link href="/oyna" className={primary}>{strings.basla}</Link>
        </>
      );
    }
  }

  // "¿Kaça Gider?": the accent part in yellow, as on the poster.
  const split = strings.appName.lastIndexOf(strings.appNameAccent);
  const fade = `pointer-events-none fixed inset-x-0 transition-opacity duration-700 ${shown ? "opacity-100" : "opacity-0"}`;
  return (
    <div className="relative min-h-dvh bg-ink text-white">
      <CarMosaic mosaic={state.status === "live" ? state.mosaic : null} date={state.date} onDone={() => setShown(true)} />
      {/* Soft dark fades behind the title and the bottom text, so they read over the busy mosaic. */}
      <div aria-hidden="true" className={`${fade} top-0 h-[24dvh] bg-gradient-to-b from-[#0e0838]/90 via-[#0e0838]/50 to-transparent`} />
      <div aria-hidden="true" className={`${fade} bottom-0 h-[52dvh] bg-gradient-to-t from-[#0e0838] via-[#0e0838]/85 to-transparent`} />
      {/* Title and bottom block arrive as the zoom-out ends; the car stays free in between. */}
      <div data-poster
        className={`${shown ? "fx-rise" : "opacity-0"} relative mx-auto flex min-h-dvh max-w-md flex-col items-center justify-between gap-8 px-5 pb-6 pt-7 text-center sm:pb-10 sm:pt-10`}>
        <header className="flex flex-col items-center gap-1 [text-shadow:0_2px_8px_rgb(0_0_0/0.5)]">
          <h1 className="text-balance text-4xl font-bold tracking-tight sm:text-5xl">
            {strings.appName.slice(0, split)}<span className="text-yellow-400">{strings.appName.slice(split)}</span>
          </h1>
          <p className="text-indigo-100">{subtitle}</p>
        </header>
        <section className="flex w-full flex-col items-center gap-4">{body}<ZorDoorRow zor={zor} /><ArchiveDoorRow /></section>
      </div>
    </div>
  );
}
