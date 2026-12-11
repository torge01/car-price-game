import type { CSSProperties } from "react";
import { scorePosition } from "@/lib/histogram";
import { formatMultiplier } from "@/lib/format";
import { strings } from "@/lib/strings";

// From the owner's v0 design (branch v0/guess-screen-gearbox, Chat 12): a dark speedometer for the daily score with a
// gold arc. ×1 far left, ×3 and worse far right (same log axis as the score chart). The needle and arc sweep in when
// the score card reveals (--hero-delay).
const CX = 80;
const CY = 82;
const R = 56;

function point(t: number, radius: number) {
  const a = Math.PI * t;
  return [Math.round((CX - radius * Math.cos(a)) * 100) / 100, Math.round((CY - radius * Math.sin(a)) * 100) / 100] as const;
}

const at = (score: number) => Math.round(scorePosition(score) * 1000) / 1000;
const MAJOR = [
  { value: 1, label: "×1" },
  { value: 1.5, label: "×1,5" },
  { value: 2, label: "×2" },
  { value: 3, label: "×3+" },
];
const MINOR = [1.25, 1.75, 2.25, 2.5, 2.75];

export function ScoreGauge({ score, className = "" }: { score: number; className?: string }) {
  const t = at(score);
  const angle = Math.round((t * 180 - 90) * 10) / 10;
  const arc = `M${CX - R},${CY} A${R},${R} 0 0 1 ${CX + R},${CY}`;
  const inner = `M${CX - R + 9},${CY} A${R - 9},${R - 9} 0 0 1 ${CX + R - 9},${CY}`;
  const len = Math.max(t * 100, 0.8);
  return (
    <svg viewBox="0 0 160 96" role="img" aria-label={`${strings.dailyScore} ${formatMultiplier(score)}`} className={`h-auto shrink-0 ${className}`}>
      <path d={arc} fill="none" className="stroke-indigo-200/10" strokeWidth={7} />
      <path d={arc} fill="none" className="karne-arc stroke-yellow-400" strokeWidth={7} pathLength={100}
        strokeDasharray={`${len} 100`} style={{ "--len": `${len}` } as CSSProperties} />
      <path d={inner} fill="none" className="stroke-indigo-200/25" strokeWidth={1} />
      {MINOR.map((v) => {
        const [x1, y1] = point(at(v), R - 9);
        const [x2, y2] = point(at(v), R - 13);
        return <line key={v} x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-indigo-200/35" strokeWidth={1} />;
      })}
      {MAJOR.map(({ value, label }) => {
        const tt = at(value);
        const [x1, y1] = point(tt, R - 9);
        const [x2, y2] = point(tt, R - 17);
        const [lx, ly] = point(tt, R + 12);
        return (
          <g key={value}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} className="stroke-indigo-200" strokeWidth={1.5} />
            <text x={tt < 0.05 ? lx + 8 : tt > 0.95 ? lx - 8 : lx} y={tt < 0.05 || tt > 0.95 ? ly + 12 : ly + 3} textAnchor="middle"
              className="fill-indigo-300 text-[8.5px] font-bold">
              {label}
            </text>
          </g>
        );
      })}
      <g className="karne-needle"
        style={{ "--a": `${angle}deg`, transform: `rotate(${angle}deg)`, transformOrigin: `${CX}px ${CY}px` } as CSSProperties}>
        <path d={`M${CX - 2.4},${CY} L${CX},${CY - R + 4} L${CX + 2.4},${CY} Z`} className="fill-indigo-200" />
      </g>
      <circle cx={CX} cy={CY} r={6} className="fill-panel-raised stroke-indigo-200/40" strokeWidth={1} />
      <circle cx={CX} cy={CY} r={2.6} className="fill-yellow-400" />
    </svg>
  );
}
