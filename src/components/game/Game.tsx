'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CarReveal, DayResults, PhotoCar, PublicCar, TodayState } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatDotDate, raceNumber } from "@/lib/format";
import { ListingView } from "./ListingView";
import { PhotoOnlyView } from "./PhotoOnlyView";
import { GuessBox } from "./GuessBox";
import { RevealView } from "./RevealView";
import { ResultsView } from "./ResultsView";
import { TopBar } from "./TopBar";

export function Game({ initial, zorOpen = false, past = false }: { initial: TodayState; zorOpen?: boolean; past?: boolean }) {
  const router = useRouter();
  const live = initial.status === "live" ? initial : null;
  const zor = live?.mode === "zor";
  const tag = zor ? strings.zorTag : undefined;
  const note = past && live ? `${formatDotDate(live.date)} · ${strings.race} ${raceNumber(live.date)}` : undefined;
  const [reveals, setReveals] = useState<CarReveal[]>(live?.reveals ?? []);
  const [results, setResults] = useState<DayResults | null>(live?.results ?? null);
  // Confetti only when the player finishes the day here, not when they come back to look at their results.
  const [finishedBefore] = useState(() => live?.results != null);
  // The reveal currently on screen (set right after a guess, cleared by "next").
  const [showing, setShowing] = useState<CarReveal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!live) {
    return (
      <div className="flex min-h-dvh flex-col bg-night text-white">
        <TopBar label={null} gear={null} />
        <div className="mx-auto w-full max-w-md px-4 py-16 text-center">
          <h1 className="text-2xl font-extrabold">{strings.appName}</h1>
          <p className="mt-3 text-indigo-200">{strings.yakinda}</p>
        </div>
      </div>
    );
  }

  const cars: PhotoCar[] = live.cars;
  const total = cars.length;
  // A refresh brings new server state (e.g. a pulled car): merge it with what was guessed locally.
  const allReveals = [...reveals, ...live.reveals.filter((r) => !reveals.some((x) => x.carId === r.carId))].filter((r) =>
    cars.some((c) => c.id === r.carId),
  );
  const shownResults = results ?? live.results;
  const guessedIds = new Set(allReveals.map((r) => r.carId));
  const current = cars.find((c) => !guessedIds.has(c.id)) ?? null;

  const submit = async (carId: string, value: number) => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(past ? "/api/late-guess" : "/api/guess", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ carId, guess: value }),
      });
      // 409: the day moved on. 404: the car was pulled after this page loaded. Either way the server state changed: reload it.
      if (res.status === 409 || res.status === 404) {
        router.refresh();
        return;
      }
      if (!res.ok) {
        setError(strings.errorSubmit);
        return;
      }
      const data = (await res.json()) as { reveal: CarReveal; results: DayResults | null };
      setReveals((prev) => (prev.some((r) => r.carId === data.reveal.carId) ? prev : [...prev, data.reveal]));
      setResults(data.results);
      setShowing(data.reveal);
    } catch {
      setError(strings.errorSubmit);
    } finally {
      setSubmitting(false);
    }
  };

  const guessArea = (car: PhotoCar) => {
    const inner = (
      <>
        {error && <p role="alert" className="px-4 pt-2 text-sm font-bold text-yellow-300">{error}</p>}
        <GuessBox key={`guess-${car.id}`} onSubmit={(v) => submit(car.id, v)} disabled={submitting} />
      </>
    );
    return live.mode === "zor"
      ? <PhotoOnlyView key={`photos-${car.id}`} car={car}>{inner}</PhotoOnlyView>
      : <ListingView key={`listing-${car.id}`} car={car as PublicCar}>{inner}</ListingView>;
  };

  let body: React.ReactNode;
  if (showing) {
    const index = cars.findIndex((c) => c.id === showing.carId);
    body = (
      <>
        {/* After the last guess the engine cools down (rev bar drops, plate cools). */}
        <TopBar label={`${strings.carOf} ${index + 1} / ${total}`} gear={index + 1} cooling={allReveals.length >= total} tag={tag} note={note} />
        <RevealView
          reveal={showing}
          title={zor ? showing.title : undefined}
          isLast={allReveals.length >= total}
          past={past}
          onNext={() => setShowing(null)}
        />
      </>
    );
  } else if (shownResults) {
    body = (
      <>
        <TopBar label={`${formatDotDate(live.date)} · ${strings.race} ${raceNumber(live.date)}`} gear={null} />
        <ResultsView date={live.date} results={shownResults} celebrate={!finishedBefore} mode={live.mode} zorOpen={zorOpen} past={past} onDay={live.resultsOnDay} />
      </>
    );
  } else if (current) {
    body = (
      <>
        <TopBar label={`${strings.carOf} ${cars.indexOf(current) + 1} / ${total}`} gear={cars.indexOf(current) + 1} tag={tag} note={note} />
        {guessArea(current)}
      </>
    );
  } else {
    // Every car guessed but no results (e.g. a car was pulled mid-day): nothing left to play.
    body = <TopBar label={null} gear={null} />;
  }

  return <div className="flex min-h-dvh flex-col bg-night text-white">{body}</div>;
}
