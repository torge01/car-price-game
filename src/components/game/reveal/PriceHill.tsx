'use client';

import { useId } from "react";
import { strings } from "@/lib/strings";
import { formatShortTL, formatTL } from "@/lib/format";
import { HILL_MIN_GUESSES, smoothBins } from "@/lib/hill";
import { GUESS_AXIS_FACTOR } from "@/lib/histogram";
import { useCountUp } from "../results/useCountUp";

// From the owner's v0 design (Chat 9). The server's bins cover ÷GUESS_AXIS_FACTOR…×GUESS_AXIS_FACTOR (0..1, answer at
// 0.5). The chart zooms to ÷2…×2 and widens just enough to keep the player's guess in view, like the design.
const MIN_HALF = (0.5 * Math.log(2)) / Math.log(GUESS_AXIS_FACTOR);
const p2 = (v: number) => (Math.round(v * 100) / 100).toFixed(2);

/** Half-width of the visible window around the answer, in 0..1 axis units: ÷2…×2 at least, ÷3…×3 at most. */
export function zoomHalf(youPos: number): number {
  return Math.min(0.5, Math.max(MIN_HALF, Math.abs(youPos - 0.5)));
}

type Props = {
  price: number;
  guess: number;
  bins: number[];
  dots: number[] | null;
  youPos: number;
  total: number;
  rank: number | null;
};

export function PriceHill({ price, guess, bins, dots, youPos, total, rank }: Props) {
  const id = useId();
  const you = Math.min(1, Math.max(0, youPos));
  const half = zoomHalf(you);
  const lo = 0.5 - half;
  // Axis position (0..1) -> percent across the visible window, clamped to its edges.
  const at = (p: number) => Math.min(100, Math.max(0, ((p - lo) / (2 * half)) * 100));
  const x = at(you);

  // Hill: smooth all bins, keep the ones inside the window, rescale so the tallest visible point touches the top.
  let line: string | null = null;
  let area: string | null = null;
  if (total >= HILL_MIN_GUESSES && bins.length > 0) {
    const h = smoothBins(bins);
    const pts = h.map((v, i) => ({ c: (i + 0.5) / h.length, v })).filter((pt) => pt.c >= lo && pt.c <= 1 - lo);
    const peak = Math.max(...pts.map((pt) => pt.v));
    if (pts.length > 1 && peak > 0) {
      const xy = pts.map((pt) => `${p2(at(pt.c))},${p2(95 - (84 * pt.v) / peak)}`);
      const first = xy[0].split(",")[1];
      const last = xy[xy.length - 1].split(",")[1];
      line = `M0,${first} L${xy.join(" L")} L100,${last}`;
      area = `${line} L100,100 L0,100 Z`;
    }
  }

  const closer = rank !== null ? Math.max(0, rank - 1) : 0;
  const reveal = useCountUp(1, 1100, 0, 450);
  const bandHalf = Math.abs(50 - x) * reveal;
  const shownCount = Math.round(closer * reveal);
  const edge = GUESS_AXIS_FACTOR ** (2 * half);
  const label = strings.guessSpreadAria.replace("{p}", formatTL(price)).replace("{g}", formatShortTL(guess));

  return (
    <figure className="fx-rise rounded-3xl bg-white p-4 shadow-soft sm:p-6" style={{ "--delay": "120ms" } as React.CSSProperties}>
      <h2 className="font-bold">{strings.guessSpread}</h2>
      <div className="relative mt-2 h-[clamp(90px,19dvh,160px)]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[74%] w-full" role="img" aria-label={label}>
          <title>{label}</title>
          <defs>
            <clipPath id={id}>
              <rect x={p2(50 - bandHalf)} width={p2(2 * bandHalf)} height="100" />
            </clipPath>
          </defs>
          {area && line && (
            <>
              <path className="hill fill-indigo-600/10" d={area} />
              <path className="band fill-indigo-600/55" d={area} clipPath={`url(#${id})`} />
              <path className="hill-line stroke-indigo-600" d={line} fill="none" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
            </>
          )}
        </svg>
        {/* Without a hill (few guesses yet) the closer-than-you band is a strip on the base line. */}
        {!area && x !== 50 && (
          <div className="band absolute bottom-0 h-2 -translate-y-px rounded-full bg-indigo-600/40"
            style={{ left: `${p2(50 - bandHalf)}%`, width: `${p2(2 * bandHalf)}%` }} />
        )}
        <div className="absolute inset-x-0 bottom-0 h-px bg-ink/30" />
        <div className="answer absolute bottom-0 left-1/2 top-6 w-0.5 -translate-x-1/2 bg-ink" />
        <div className="absolute inset-y-0 w-px bg-ink/45" style={{ left: `${p2(x)}%` }} />
        <div aria-hidden="true" className="absolute bottom-0 top-6 border-l border-dashed border-ink/35" style={{ left: `${p2(100 - x)}%` }} />
        {dots?.map((d, i) => (
          <span key={i} aria-hidden="true" className="dot absolute bottom-0 size-2 -translate-x-1/2 translate-y-1/2 rounded-full bg-mist-ink/40"
            style={{ left: `${p2(at(d))}%` }} />
        ))}
        <span className="you absolute bottom-0 size-3 -translate-x-1/2 translate-y-1/2 rounded-full bg-yellow-400 ring-2 ring-white" style={{ left: `${p2(x)}%` }} />
        <span aria-hidden="true"
          className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-xs font-bold tabular-nums text-indigo-600 shadow-soft"
          style={{ opacity: Math.min(1, reveal * 2.5), transform: `scale(${0.85 + 0.15 * Math.min(1, reveal * 2)})` }}>
          {closer === 0 ? strings.nobodyCloser : strings.closerCount.replace("{n}", shownCount.toLocaleString("tr-TR"))}
        </span>
        <span className="absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-yellow-400 px-2.5 py-1 text-sm font-bold text-ink"
          style={{ left: `clamp(3.2rem, ${p2(x)}%, calc(100% - 3.2rem))` }}>
          {strings.sen} · {formatShortTL(guess)}
        </span>
      </div>
      <div className="mt-2 grid grid-cols-3 text-sm text-mist-ink" aria-hidden="true">
        <span>{formatShortTL(price / edge)}</span>
        <b className="text-center text-ink">{strings.cevapLabel}</b>
        <span className="text-right">{formatShortTL(price * edge)}</span>
      </div>
      <div className="flex justify-between text-xs text-mist-ink" aria-hidden="true">
        <span>← {strings.cheap}</span>
        <span>{strings.expensive} →</span>
      </div>
      {x !== 50 && (
        <figcaption className="mt-3 border-t border-line pt-2">
          <p className="flex items-center gap-2 text-sm leading-tight text-mist-ink">
            <span className="size-2.5 shrink-0 rounded-sm bg-indigo-600/55" />
            {strings.bandCaptionCar}
          </p>
        </figcaption>
      )}
    </figure>
  );
}
