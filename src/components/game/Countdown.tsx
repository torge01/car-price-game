'use client';

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { strings } from "@/lib/strings";
import { msUntilNextIstanbulMidnight } from "@/lib/day";

function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(total / 3600))}:${p(Math.floor((total % 3600) / 60))}:${p(total % 60)}`;
}

/**
 * "card": big centred card. "tiles": one row with the time in dark digit tiles (results screen). "poster": title,
 * clock and note under each other in light colours, for the start screen's dark poster. "night": the dark results
 * screen (owner's v0 design, Chat 12): a thin outlined strip, the time as HH : MM : SS tiles.
 */
export function Countdown({ className = "", variant = "card" }: { className?: string; variant?: "card" | "tiles" | "poster" | "night" }) {
  const router = useRouter();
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

  // Before the clock starts, show a placeholder so the card doesn't jump.
  const time = left === null ? "--:--:--" : formatCountdown(left);
  const digits = time.replace(/:/g, "").split("");
  const poster = variant === "poster";
  const timer = (
    <p className="countdown-time flex shrink-0 items-center gap-0.5 tabular-nums lg:gap-1" role="timer" aria-label={time}>
      {digits.map((d, i) => (
        <span key={i} className="flex items-center gap-0.5 lg:gap-1" aria-hidden="true">
          {i > 0 && i % 2 === 0 && <span className={`text-sm font-bold lg:px-0.5 lg:text-xl ${poster ? "text-white/50" : "text-indigo-600/40"}`}>:</span>}
          <span className={`grid h-7 w-5 place-items-center rounded-md text-sm font-bold text-white lg:h-10 lg:w-8 lg:rounded-lg lg:text-xl ${
            poster ? "bg-white/15 ring-1 ring-white/20 backdrop-blur-sm" : "bg-ink shadow-[inset_0_-6px_10px_-6px_rgb(0_0_0/0.5)]"}`}>
            {d}
          </span>
        </span>
      ))}
    </p>
  );
  if (variant === "night") {
    const parts = time.split(":");
    return (
      <section aria-label={strings.countdownTitle}
        className={`flex items-center justify-between gap-3 rounded-2xl border border-hairline px-4 py-2.5 ${className}`}>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 className="whitespace-nowrap text-[10px] font-bold uppercase tracking-[0.08em] text-indigo-300">{strings.countdownTitle}</h2>
          <p className="truncate text-xs text-indigo-200/70">{strings.countdownNote}</p>
        </div>
        <p className="countdown-time flex shrink-0 items-center gap-1" role="timer" aria-label={time}>
          {parts.map((part, i) => (
            <span key={i} className="flex items-center gap-1" aria-hidden="true">
              {i > 0 && <span className="text-xs text-indigo-300">:</span>}
              <span className="rounded-[3px] bg-panel px-1.5 py-1 text-sm font-bold tabular-nums text-indigo-200 ring-1 ring-hairline">{part}</span>
            </span>
          ))}
        </p>
      </section>
    );
  }
  if (poster) {
    return (
      <section aria-label={strings.countdownTitle} data-variant="poster" className={`flex flex-col items-center gap-2 ${className}`}>
        <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-yellow-400">{strings.countdownTitle}</p>
        {timer}
        <p className="text-pretty text-sm leading-snug text-indigo-100">{strings.countdownNote}</p>
      </section>
    );
  }
  if (variant === "tiles") {
    return (
      <section aria-label={strings.countdownTitle}
        className={`flex items-center justify-between gap-3 rounded-2xl bg-white px-3 py-2 shadow-soft lg:gap-4 lg:rounded-3xl lg:px-5 lg:py-3 ${className}`}>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-indigo-600 lg:text-[11px] lg:tracking-[0.18em]">
            {strings.countdownTitle}
          </p>
          <p className="mt-0.5 text-[11px] leading-tight text-mist-ink lg:text-xs">{strings.countdownNote}</p>
        </div>
        {timer}
      </section>
    );
  }
  return (
    <section
      aria-label={strings.countdownTitle}
      className={`w-full rounded-2xl bg-indigo-50 px-5 py-4 text-center ring-1 ring-indigo-100 ${className}`}
    >
      <div className="text-xs font-bold uppercase tracking-wider text-indigo-500 lg:text-sm">{strings.countdownTitle}</div>
      <div className="countdown-time my-1 font-mono text-4xl font-black tabular-nums tracking-tight text-indigo-900 lg:text-5xl" aria-live="off">
        {time}
      </div>
      <div className="text-sm text-slate-600 lg:text-base">{strings.countdownNote}</div>
    </section>
  );
}
