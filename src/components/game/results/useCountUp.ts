'use client';

import { useEffect, useState } from "react";

/**
 * Counts from `from` to `target` with an ease-out, starting after `delay` ms; jumps straight there when the player prefers
 * reduced motion.
 */
export function useCountUp(target: number, duration = 1800, from = 1, delay = 0) {
  const [value, setValue] = useState(from);

  useEffect(() => {
    // Reduced motion: the first frame already shows the final value.
    const instant = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const nextFrame = (cb: (now: number) => void) =>
      typeof requestAnimationFrame === "function" ? requestAnimationFrame(cb) : window.setTimeout(() => cb(performance.now()), 16);
    const cancel = (id: number) => (typeof cancelAnimationFrame === "function" ? cancelAnimationFrame(id) : window.clearTimeout(id));
    let id = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const progress = instant ? 1 : Math.min(Math.max((now - start) / duration, 0), 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      setValue(from + (target - from) * eased);
      if (progress < 1) id = nextFrame(tick);
    };
    id = nextFrame(tick);
    return () => cancel(id);
  }, [target, duration, from, delay]);

  return value;
}
