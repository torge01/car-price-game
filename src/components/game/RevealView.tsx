'use client';

import type { CSSProperties } from "react";
import type { CarReveal } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMiss, formatMultiplier, formatThousands, formatTL } from "@/lib/format";
import { RankLine } from "./RankLine";
import { PriceHill } from "./reveal/PriceHill";
import { MiniSpeedometer } from "./reveal/MiniSpeedometer";
import { useCountUp } from "./results/useCountUp";

type Props = {
  /** A past (archive) day: the rank line says "if you had played that day". */
  past?: boolean;
  reveal: CarReveal;
  isLast: boolean;
  onNext: () => void;
  /** Car title, shown at the top (zor mode only: regular players already saw it). */
  title?: string;
};

type Direction = "low" | "high" | "spot";

// Answer card from the owner's v0 design (branch v0/guess-screen-gearbox, Chat 12): the real price and your guess as
// two points on a dashed line (the higher one on top), and between them a chip with the miss and a mini speedometer.
// A spot-on guess gets a yellow chip, a yellow line and sparks. Under it the dark "Kim ne kadar yaklaştı?" chart.
// v0 drew this page light; the owner asked for it dark like the other game screens: the real price in lilac (like the
// answer line in the chart), your guess with a gold dot (like your pin in the chart).
function directionOf(guess: number, price: number, multiplier: number): Direction {
  if (Math.round(multiplier * 100) <= 100) return "spot";
  return guess < price ? "low" : "high";
}

function ValueRow({ label, value, real, kind }: { label: string; value: number; real: number; kind: "price" | "guess" }) {
  return (
    <div className="relative flex items-center gap-4">
      <span aria-hidden="true"
        className={`relative z-10 size-3.5 shrink-0 rounded-full ${kind === "price" ? "bg-indigo-200" : "border-2 border-yellow-400 bg-panel"}`} />
      <div className="min-w-0">
        <p className="text-sm font-medium text-indigo-300">{label}</p>
        <p className="sr-only">{formatTL(real)}</p>
        <p aria-hidden="true"
          className={`text-[34px] font-bold leading-tight tracking-tight tabular-nums ${kind === "price" ? "text-indigo-200" : "text-white"}`}>
          {formatThousands(value)}
          <span className="ml-1.5 text-lg font-bold">{strings.currencyTL}</span>
        </p>
      </div>
    </div>
  );
}

function Arrow({ direction }: { direction: "low" | "high" }) {
  return (
    <svg viewBox="0 0 10 10" className="size-2.5 shrink-0" aria-hidden="true">
      <path d={direction === "low" ? "M1,2 L9,2 L5,9 Z" : "M1,8 L9,8 L5,1 Z"} className="fill-current" />
    </svg>
  );
}

const SPARKS = Array.from({ length: 10 }, (_, i) => ({
  "--r": `${i * 36}deg`,
  "--d": `${i % 2 ? 30 : 40}px`,
  animationDelay: `${900 + (i % 3) * 60}ms`,
})) as CSSProperties[];

function DiffBadge({ direction, missText, multiplier }: { direction: Direction; missText: string; multiplier: number }) {
  if (direction === "spot") {
    return (
      <div className="relative">
        {SPARKS.map((style, i) => (
          <span key={i} className="answer-spark h-2 w-0.5 rounded-full bg-yellow-400" style={style} aria-hidden="true" />
        ))}
        <div className="answer-pop relative flex items-center gap-2.5 rounded-xl bg-yellow-400 py-1.5 pl-2.5 pr-3 text-ink shadow-[0_8px_20px_-10px_rgb(250_204_21/0.9)]">
          <MiniSpeedometer multiplier={multiplier} tone="gold" />
          <span className="text-sm font-bold tabular-nums">{formatMultiplier(multiplier)}</span>
          <span className="h-4 w-px bg-ink/20" aria-hidden="true" />
          <span className="text-pretty text-sm font-semibold leading-snug">{missText}</span>
        </div>
      </div>
    );
  }
  return (
    <div className="answer-pop flex items-stretch overflow-hidden rounded-xl text-sm font-bold shadow-[0_8px_20px_-12px_rgb(0_0_0/0.7)] ring-1 ring-hairline">
      <span className="flex items-center gap-1.5 bg-panel-raised px-3 py-1.5 text-indigo-200">
        <Arrow direction={direction} />
        {missText}
      </span>
      <span className="flex items-center gap-2 bg-indigo-600 py-1.5 pl-2 pr-3 tabular-nums text-white">
        <MiniSpeedometer multiplier={multiplier} />
        {formatMultiplier(multiplier)}
      </span>
    </div>
  );
}

export function RevealView({ reveal, isLast, onNext, title, past = false }: Props) {
  const { price, guess, multiplier, histogram, rank } = reveal;
  const { total } = histogram;
  const direction = directionOf(guess, price, multiplier);
  const missText = formatMiss(guess, price, strings.exactHitLong);
  // The price counts from your guess to the real price.
  const shownPrice = Math.round(useCountUp(price, 800, guess, 250));

  const priceRow = <ValueRow key="price" label={strings.priceLabel} value={shownPrice} real={price} kind="price" />;
  const guessRow = <ValueRow key="guess" label={strings.yourGuess} value={guess} real={guess} kind="guess" />;
  const rows = direction === "high" ? [guessRow, priceRow] : [priceRow, guessRow];

  return (
    <div className="flex min-h-[calc(100dvh-var(--topbar-h))] flex-col bg-night text-indigo-100">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-3 px-4 pb-6 pt-4">
        {title && <h2 className="text-balance text-center text-xl font-bold text-white">{title}</h2>}
        <section aria-label={strings.scoreAndPrice}
          className={`answer-rise card-surface relative rounded-[28px] px-5 py-5${direction === "spot" ? " ring-2 ring-yellow-400" : ""}`}>
          <div className="relative flex flex-col">
            <span aria-hidden="true"
              className={`absolute bottom-[34px] left-[6px] top-[34px] w-0.5 ${
                direction === "spot" ? "bg-yellow-400" : "bg-[repeating-linear-gradient(to_bottom,rgb(255_255_255/0.18)_0_4px,transparent_4px_8px)]"}`} />
            {rows[0]}
            <div className="relative z-10 flex py-2.5 pl-[30px]">
              <DiffBadge direction={direction} missText={missText} multiplier={multiplier} />
            </div>
            {rows[1]}
          </div>
        </section>

        {total >= 1 && (
          <PriceHill price={price} guess={guess} bins={histogram.bins} dots={histogram.dots} youPos={histogram.youPos} total={total} rank={rank} />
        )}
        {total > 1 && rank !== null && (
          <RankLine n={total.toLocaleString("tr-TR")} rank={rank} pill template={past ? strings.archiveRankLine : undefined}
            className="mt-auto text-center text-base font-semibold [&>b]:ml-1 [&>b]:mr-0.5 [&>b]:inline-block [&>b]:rounded-lg [&>b]:bg-yellow-400 [&>b]:px-2 [&>b]:py-0.5 [&>b]:text-night [&>b]:tabular-nums" />
        )}

        <button
          type="button"
          onClick={onNext}
          className="flex h-14 w-full shrink-0 items-center justify-center rounded-full bg-indigo-600 px-4 text-lg font-semibold text-white shadow-[0_12px_28px_-10px_rgb(79_70_229/0.6)] transition hover:brightness-110 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-600/30"
        >
          {isLast ? strings.seeResult : strings.sonrakiAraba}
        </button>
      </div>
    </div>
  );
}
