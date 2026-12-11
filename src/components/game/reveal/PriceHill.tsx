'use client';

import { useId } from "react";
import { strings } from "@/lib/strings";
import { formatShortTL, formatTL } from "@/lib/format";
import { sigmaFor, smoothBins } from "@/lib/hill";
import { GUESS_AXIS_FACTOR } from "@/lib/histogram";

// From the owner's v0 designs (Chat 9 layout; Chat 12 dark look: a night panel, lilac hill, the closer-than-you band
// glowing, gold "Sen" pin, everything fading in one after another). The server's bins cover ÷GUESS_AXIS_FACTOR…×GUESS_AXIS_FACTOR (0..1, answer at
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
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const you = Math.min(1, Math.max(0, youPos));
  const half = zoomHalf(you);
  const lo = 0.5 - half;
  // Axis position (0..1) -> percent across the visible window, clamped to its edges.
  const at = (p: number) => Math.min(100, Math.max(0, ((p - lo) / (2 * half)) * 100));
  const x = at(you);

  // Hill: smooth all bins, keep the ones inside the window, rescale so the tallest visible point touches the top.
  let line: string | null = null;
  let area: string | null = null;
  if (bins.length > 0) {
    const h = smoothBins(bins, sigmaFor(total));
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
  const bandHalf = Math.abs(50 - x);
  const edge = GUESS_AXIS_FACTOR ** (2 * half);
  const label = strings.guessSpreadAria.replace("{p}", formatTL(price)).replace("{g}", formatShortTL(guess));
  const ids = { fill: `${id}f`, band: `${id}b`, tint: `${id}t` };
  // Dots of guesses closer than yours are brighter.
  const youDist = Math.abs(you - 0.5);

  return (
    <figure className="flex flex-col gap-3 rounded-[28px] border border-hairline bg-night px-5 py-4 shadow-soft">
      <h2 className="text-base font-bold text-indigo-200">{strings.guessSpread}</h2>
      <div className="relative h-[clamp(110px,22dvh,180px)]">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[78%] w-full overflow-visible" role="img" aria-label={label}>
          <title>{label}</title>
          <defs>
            <linearGradient id={ids.fill} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#a5b4fc" stopOpacity="0.34" />
              <stop offset="1" stopColor="#a5b4fc" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id={ids.band} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#c7d2fe" stopOpacity="0.85" />
              <stop offset="1" stopColor="#a5b4fc" stopOpacity="0.35" />
            </linearGradient>
            <linearGradient id={ids.tint} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#c7d2fe" stopOpacity="0" />
              <stop offset="1" stopColor="#c7d2fe" stopOpacity="0.14" />
            </linearGradient>
            <clipPath id={id}>
              <rect x={p2(50 - bandHalf)} width={p2(2 * bandHalf)} height="100" />
            </clipPath>
          </defs>
          {[11, 53].map((y) => (
            <line key={y} x1="0" x2="100" y1={y} y2={y} stroke="rgb(255 255 255 / 0.1)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />
          ))}
          {area && line && (
            <>
              <path className="hill chart-fade" d={area} fill={`url(#${ids.fill})`} />
              <g className="chart-band">
                {bandHalf > 0 && <rect x={p2(50 - bandHalf)} y="0" width={p2(2 * bandHalf)} height="100" fill={`url(#${ids.tint})`} />}
                <g clipPath={`url(#${id})`} style={{ filter: "drop-shadow(0 0 4px rgb(199 210 254 / 0.55))" }}>
                  <path className="band" d={area} fill={`url(#${ids.band})`} />
                  <path d={line} fill="none" stroke="#c7d2fe" strokeWidth="2.25" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                </g>
              </g>
              <path className="hill-line chart-draw" d={line} fill="none" stroke="#a5b4fc" strokeWidth="2" strokeLinecap="round"
                strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
        </svg>
        {/* Fallback if there is nothing to draw: the closer-than-you band as a strip on the base line. */}
        {!area && x !== 50 && (
          <div className="band chart-band absolute bottom-0 h-2 -translate-y-px rounded-full bg-indigo-200/60"
            style={{ left: `${p2(50 - bandHalf)}%`, width: `${p2(2 * bandHalf)}%` }} />
        )}
        <div className="absolute inset-x-0 bottom-0 h-px bg-white/15" />
        <div aria-hidden="true" className="chart-band absolute bottom-0 top-[22%] border-l border-dashed border-indigo-300/60" style={{ left: `${p2(100 - x)}%` }} />
        <div className="answer chart-pin absolute -bottom-1.5 left-1/2 top-[18%] w-[1.5px] -translate-x-1/2 rounded-full bg-indigo-200" />
        {dots && (
          <div className="chart-dots">
            {dots.map((d, i) => {
              const nearer = Math.abs(d - 0.5) < youDist;
              return (
                <span key={i} aria-hidden="true"
                  className={`dot absolute bottom-0 size-1.5 -translate-x-1/2 translate-y-1/2 rounded-full ring-[1.25px] ring-night ${nearer ? "bg-indigo-200" : "bg-indigo-300/55"}`}
                  style={{ left: `${p2(at(d))}%` }} />
              );
            })}
          </div>
        )}
        <div className="chart-pin" aria-hidden="true">
          <div className="absolute bottom-0 top-[12%] w-[1.5px] -translate-x-1/2 bg-yellow-400" style={{ left: `${p2(x)}%` }} />
          <span className="you absolute bottom-0 size-[11px] -translate-x-1/2 translate-y-1/2 rounded-full bg-yellow-400 ring-2 ring-white" style={{ left: `${p2(x)}%` }} />
        </div>
        <span aria-hidden="true"
          className="chart-pop absolute bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-white/15 bg-night px-3 py-1 text-xs font-semibold tabular-nums text-indigo-200 [animation-delay:1250ms]">
          {closer === 0 ? strings.nobodyCloser : strings.closerCount.replace("{n}", closer.toLocaleString("tr-TR"))}
        </span>
        <span className="chart-pop absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-yellow-400 px-3 py-1 text-xs font-bold text-ink shadow-[0_6px_18px_-6px_#facc15]"
          style={{ left: `${p2(Math.min(84, Math.max(16, x)))}%` }}>
          {strings.sen} · {formatShortTL(guess)}
        </span>
      </div>
      <div className="grid grid-cols-3 items-start text-xs leading-relaxed" aria-hidden="true">
        <span className="flex flex-col text-indigo-300">
          <span className="font-semibold tabular-nums text-indigo-200">{formatShortTL(price / edge)}</span>
          <span>← {strings.cheap}</span>
        </span>
        <b className="text-center text-sm text-indigo-200">{strings.cevapLabel}</b>
        <span className="flex flex-col items-end text-indigo-300">
          <span className="font-semibold tabular-nums text-indigo-200">{formatShortTL(price * edge)}</span>
          <span>{strings.expensive} →</span>
        </span>
      </div>
      {x !== 50 && closer > 0 && (
        <figcaption className="flex items-center gap-2 border-t border-hairline pt-3 text-sm text-indigo-200">
          <span aria-hidden="true" className="size-3 shrink-0 rounded-[3px] bg-indigo-200 shadow-[0_0_10px_1px_#a5b4fc]" />
          {strings.bandCaptionCar}
        </figcaption>
      )}
    </figure>
  );
}
