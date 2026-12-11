import type { CSSProperties } from "react";
import type { DayResults } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMiss, formatMultiplier } from "@/lib/format";
import { AccuracyBar, guessOffset } from "./AccuracyBar";
import { BestRowChime } from "./sounds";

// From the owner's v0 design (branch v0/guess-screen-gearbox, Chat 12): the day's cars land one by one with a small
// shake; the best car waits a beat, then hits harder, with a shine, gold sparks, an "En iyi" tag and a chime.
type Car = DayResults["perCar"][number];

const ROW_START = 500;
const ROW_GAP = 950;
const BEST_SUSPENSE = 450;
const BEST_AFTERGLOW = 900;
const BEST_HIT_OFFSET = 720;
const ROW_HIT_DURATION = 620;
const BEST_HIT_DURATION = 1200;

const SPARKS = [
  { x: "-34px", y: "-26px", d: "0ms" },
  { x: "30px", y: "-30px", d: "40ms" },
  { x: "42px", y: "6px", d: "80ms" },
  { x: "-40px", y: "10px", d: "20ms" },
  { x: "-12px", y: "30px", d: "60ms" },
  { x: "18px", y: "28px", d: "100ms" },
  { x: "0px", y: "-38px", d: "120ms" },
  { x: "-26px", y: "-4px", d: "140ms" },
];

/** Each row's start delay, the best row, and when the last row's hit settles. Without `show`, everything at once. */
export function rowTimeline(cars: Car[], show: boolean) {
  const best = Math.min(...cars.map((c) => c.multiplier));
  const bestIndex = cars.findIndex((c) => c.multiplier === best);
  if (!show) return { bestIndex, delays: cars.map(() => 0), endMs: 0 };
  const delays = cars.map(
    (_, i) => ROW_START + i * ROW_GAP + (i >= bestIndex ? BEST_SUSPENSE : 0) + (i > bestIndex ? BEST_AFTERGLOW : 0),
  );
  const endMs = Math.max(...delays.map((d, i) => d + BEST_HIT_OFFSET + (i === bestIndex ? BEST_HIT_DURATION : ROW_HIT_DURATION)));
  return { bestIndex, delays, endMs };
}

export function CarRows({ cars, show }: { cars: Car[]; show: boolean }) {
  const { bestIndex, delays } = rowTimeline(cars, show);
  return (
    <section aria-label={strings.carsSection} className="rounded-3xl border border-hairline bg-panel px-4 lg:px-6">
      <ol className="flex flex-col divide-y divide-hairline">
        {cars.map((car, i) => {
          const isBest = i === bestIndex;
          const delay = delays[i];
          return (
            <li key={car.position} className={`karne-row flex items-center gap-3 py-2 lg:py-3.5${isBest ? " karne-row-best" : ""}`}
              style={{ "--row-delay": `${delay}ms` } as CSSProperties}>
              {isBest && (
                <>
                  {show && <BestRowChime at={delay + BEST_HIT_OFFSET} />}
                  <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-xl" aria-hidden="true">
                    <span className="karne-shine-bar absolute inset-y-0 w-1/3" />
                  </span>
                  <span className="pointer-events-none absolute right-6 top-1/2" aria-hidden="true">
                    {SPARKS.map((s, k) => (
                      <span key={k} className="karne-spark absolute size-1.5 rotate-45 rounded-[1px] bg-yellow-400"
                        style={{ "--sx": s.x, "--sy": s.y, "--sd": s.d } as CSSProperties} />
                    ))}
                  </span>
                  <span aria-hidden="true"
                    className="karne-best-tag pointer-events-none absolute -top-2 right-1 rounded-[3px] bg-yellow-400 px-1.5 py-px text-[10px] font-black uppercase tracking-wider text-night">
                    {strings.bestTag}
                  </span>
                </>
              )}
              <span className="w-3 shrink-0 text-xs font-bold tabular-nums text-indigo-300">{car.position}</span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="truncate text-sm font-semibold text-indigo-100 lg:text-base">{car.title}</p>
                <div className="flex items-center gap-2.5">
                  <span className={`w-[66px] shrink-0 whitespace-nowrap text-xs lg:w-20 ${
                    car.guess === car.price ? "font-bold text-yellow-400" : "text-indigo-300"}`}>
                    {formatMiss(car.guess, car.price)}
                  </span>
                  <AccuracyBar offset={guessOffset(car.guess, car.price)} />
                </div>
              </div>
              <span className={`karne-chip shrink-0 rounded-[3px] px-2 py-1 text-xs font-bold tabular-nums lg:text-sm ${
                isBest ? "bg-yellow-400 text-night" : "bg-panel-raised text-indigo-100 ring-1 ring-hairline"}`}>
                {formatMultiplier(car.multiplier)}
                {isBest && <span className="sr-only"> ({strings.bestTag.toLocaleLowerCase("tr")})</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
