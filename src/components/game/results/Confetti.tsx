import type { CSSProperties } from "react";

// From the owner's v0 design (Chat 12): paper bits fall from the top when the score card reveals (--hero-delay).
const COLORS = ["bg-yellow-400", "bg-indigo-600", "bg-indigo-200", "bg-yellow-400", "bg-indigo-300"];

const PIECES = Array.from({ length: 26 }, (_, i) => ({
  left: `${(i * 37 + 11) % 100}%`,
  color: COLORS[i % COLORS.length],
  fall: `${240 + ((i * 53) % 220)}px`,
  drift: `${((i * 29) % 60) - 30}px`,
  spin: `${(i % 2 ? 1 : -1) * (180 + ((i * 41) % 360))}deg`,
  delay: `${(i * 47) % 420}ms`,
  duration: `${1500 + ((i * 71) % 900)}ms`,
  wide: i % 3 === 0,
}));

export function Confetti() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[70%] overflow-hidden">
      {PIECES.map((p, i) => (
        <span key={i} className={`karne-confetti absolute -top-3 rounded-[1px] ${p.color} ${p.wide ? "h-1.5 w-2.5" : "h-2.5 w-1"}`}
          style={{
            left: p.left, "--fall": p.fall, "--drift": p.drift, "--spin": p.spin,
            animationDelay: `calc(var(--hero-delay, 0ms) + 250ms + ${p.delay})`, animationDuration: p.duration,
          } as CSSProperties} />
      ))}
    </div>
  );
}
