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

export function Countdown() {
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

  if (left === null) return null;
  return <p className="mt-3 text-center text-sm text-slate-500">{strings.newCarsIn.replace("{t}", formatCountdown(left))}</p>;
}
