import type { CSSProperties } from "react";

// From the owner's v0 design (branch v0/guess-screen-gearbox): a tiny speedometer in the answer card's score chip.
// The needle swings in from the left after the card appears.
const CX = 22;
const CY = 22;
const R = 17;

/** ×1 sits at the far left (perfect), ×3 and worse pin the needle to the right. */
export function multiplierToT(multiplier: number) {
  return Math.min(Math.max((multiplier - 1) / 2, 0), 1);
}

function point(t: number, radius: number) {
  const a = Math.PI * t;
  return [Math.round((CX - radius * Math.cos(a)) * 100) / 100, Math.round((CY - radius * Math.sin(a)) * 100) / 100] as const;
}

/** `dark`: on the ink chip (white and yellow). `gold`: on the yellow chip (ink). */
export function MiniSpeedometer({ multiplier, tone = "dark" }: { multiplier: number; tone?: "dark" | "gold" }) {
  const t = multiplierToT(multiplier);
  const angle = Math.round((t * 180 - 90) * 10) / 10;
  const arc = `M${CX - R},${CY} A${R},${R} 0 0 1 ${CX + R},${CY}`;
  const gold = tone === "gold";
  const len = Math.max(t * 100, 1.5);
  return (
    <svg viewBox="0 0 44 26" className="h-[26px] w-11 shrink-0" aria-hidden="true">
      <path d={arc} fill="none" className={gold ? "stroke-ink/15" : "stroke-white/20"} strokeWidth={3} />
      <path d={arc} fill="none" className={gold ? "stroke-ink" : "stroke-yellow-400"} strokeWidth={3} pathLength={100}
        strokeDasharray={`${len} 100`} />
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
        const [x1, y1] = point(tick, R - 4);
        const [x2, y2] = point(tick, R - (tick % 0.5 === 0 ? 8 : 6));
        return <line key={tick} x1={x1} y1={y1} x2={x2} y2={y2} className={gold ? "stroke-ink/60" : "stroke-white/60"} strokeWidth={1} />;
      })}
      <g className="answer-needle"
        style={{ "--a": `${angle}deg`, transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${CY}px` } as CSSProperties}>
        <path d={`M${CX - 1.6},${CY} L${CX},${CY - R + 2} L${CX + 1.6},${CY} Z`} className={gold ? "fill-ink" : "fill-white"} />
      </g>
      <circle cx={CX} cy={CY} r={2.6} className={gold ? "fill-ink" : "fill-yellow-400"} />
    </svg>
  );
}
