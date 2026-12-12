'use client';

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CarReveal, DayResults, TodayState } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatDotDate, raceNumber } from "@/lib/format";
import { ListingView } from "./ListingView";
import { GuessBox } from "./GuessBox";
import { RevealView } from "./RevealView";
import { ResultsView } from "./ResultsView";
import { TopBar } from "./TopBar";

export function Game({ initial }: { initial: TodayState }) {
  const router = useRouter();
  // Zor mode has its own screen (not built here yet): only the regular game plays in this component.
  const live = initial.status === "live" && initial.mode === "regular" ? initial : null;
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

  const total = live.cars.length;
  // A refresh brings new server state (e.g. a pulled car): merge it with what was guessed locally.
  const allReveals = [...reveals, ...live.reveals.filter((r) => !reveals.some((x) => x.carId === r.carId))].filter((r) =>
    live.cars.some((c) => c.id === r.carId),
  );
  const shownResults = results ?? live.results;
  const guessedIds = new Set(allReveals.map((r) => r.carId));
  const current = live.cars.find((c) => !guessedIds.has(c.id)) ?? null;

  const submit = async (carId: string, value: number) => {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/guess", {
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

  let body: React.ReactNode;
  if (showing) {
    const index = live.cars.findIndex((c) => c.id === showing.carId);
    body = (
      <>
        {/* After the last guess the engine cools down (rev bar drops, plate cools). */}
        <TopBar label={`${strings.carOf} ${index + 1} / ${total}`} gear={index + 1} cooling={allReveals.length >= total} />
        <RevealView
          reveal={showing}
          isLast={allReveals.length >= total}
          onNext={() => setShowing(null)}
        />
      </>
    );
  } else if (shownResults) {
    body = (
      <>
        <TopBar label={`${formatDotDate(live.date)} · ${strings.race} ${raceNumber(live.date)}`} gear={null} />
        <ResultsView date={live.date} results={shownResults} celebrate={!finishedBefore} />
      </>
    );
  } else if (current) {
    body = (
      <>
        <TopBar label={`${strings.carOf} ${live.cars.indexOf(current) + 1} / ${total}`} gear={live.cars.indexOf(current) + 1} />
        <ListingView key={`listing-${current.id}`} car={current}>
          {error && <p role="alert" className="px-4 pt-2 text-sm font-bold text-yellow-300">{error}</p>}
          <GuessBox key={`guess-${current.id}`} onSubmit={(v) => submit(current.id, v)} disabled={submitting} />
        </ListingView>
      </>
    );
  } else {
    // Every car guessed but no results (e.g. a car was pulled mid-day): nothing left to play.
    body = <TopBar label={null} gear={null} />;
  }

  return <div className="flex min-h-dvh flex-col bg-night text-white">{body}</div>;
}
