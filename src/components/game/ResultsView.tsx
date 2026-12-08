'use client';

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { DayResults } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatMultiplier } from "@/lib/format";
import { msUntilNextIstanbulMidnight } from "@/lib/day";
import { shareText } from "@/lib/share";
import { Histogram } from "./Histogram";

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(total / 3600))}:${p(Math.floor((total % 3600) / 60))}:${p(total % 60)}`;
}

export function ResultsView({ date, results }: { date: string; results: DayResults }) {
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const refreshed = useRef(false);
  const routerRef = useRef(router);
  useEffect(() => { routerRef.current = router; });
  // Null on the server and first client render, so the clock can't cause a hydration mismatch.
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    // Fixed deadline, so the countdown reaches 0 instead of wrapping into the next day.
    const end = Date.now() + msUntilNextIstanbulMidnight();
    const tick = () => {
      const ms = Math.max(0, end - Date.now());
      setLeft(ms);
      // Midnight passed: ask the server for the new day, once.
      if (ms === 0 && !refreshed.current) {
        refreshed.current = true;
        routerRef.current.refresh();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const share = async () => {
    const text = shareText(date, results, window.location.origin);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // The player dismissed the share sheet or clipboard access was denied; nothing to do.
    }
  };

  return (
    <div>
      <div className="px-4 py-3.5 text-center">
        <div className="text-[13px] text-neutral-500">{strings.dailyScore}</div>
        <div className="my-0.5 text-[26px] font-extrabold">{formatMultiplier(results.score)}</div>
        {results.betterThanPct !== null && (
          <div className="text-[13px] text-neutral-500">
            {strings.betterThanLine
              .replace("{n}", results.players.toLocaleString("tr-TR"))
              .replace("{pct}", String(results.betterThanPct))}
          </div>
        )}
      </div>
      <Histogram
        title={strings.bugununSiralamasi}
        bins={results.histogram.bins}
        dots={null}
        youPos={results.histogram.youPos}
        leftLabel={strings.perfectLabel}
        rightLabel={strings.worstLabel}
      />
      <ul className="px-4 pb-3.5 pt-3 text-[12.5px]">
        {[...results.perCar]
          .sort((a, b) => a.position - b.position)
          .map((c) => (
            <li key={c.position} className="flex justify-between gap-3 border-b border-neutral-100 py-1.5">
              <span className="min-w-0 break-words">{c.position} · {c.title}</span>
              <b className="shrink-0">{formatMultiplier(c.multiplier)}</b>
            </li>
          ))}
      </ul>
      <div className="px-4 pb-4">
        <button type="button" onClick={share} className="w-full rounded-xl bg-green-600 py-3 font-bold text-white">
          {copied ? strings.copied : strings.paylas}
        </button>
        <p className="mt-2 text-center text-xs text-neutral-500">
          {strings.newCarsAt}
          {left !== null && ` · ${formatCountdown(left)}`}
        </p>
      </div>
    </div>
  );
}
