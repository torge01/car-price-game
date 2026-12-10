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

export function Countdown({ className = "" }: { className?: string }) {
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
