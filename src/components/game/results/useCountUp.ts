'use client';

import { useEffect, useState } from "react";

/** Counts from `from` up to `target` with an ease-out; jumps straight there when the player prefers reduced motion. */
export function useCountUp(target: number, duration = 1800, from = 1) {
  const [value, setValue] = useState(from);

  useEffect(() => {
    // Reduced motion: the first frame already shows the final value.
    const instant = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const nextFrame = (cb: (now: number) => void) =>
      typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : window.setTimeout(() => cb(performance.now()), 16);
    const cancel = (id: number) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : window.clearTimeout(id));
    let id = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = instant ? 1 : Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      setValue(from + (target - from) * eased);
      if (progress < 1) id = nextFrame(tick);
    };
    id = nextFrame(tick);
    return () => cancel(id);
  }, [target, duration, from]);

  return value;
}
