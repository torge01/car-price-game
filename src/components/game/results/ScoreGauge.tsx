import { scoreAxisTicks } from "@/lib/axis";
import { scorePosition } from "@/lib/histogram";

// A speedometer for the daily score: ×1 at the left end, ×3+ at the right (same log axis as the hill chart).
const CX = 150;
const CY = 156;
const R = 124;
const round = (v: number) => Math.round(v * 100) / 100;

function point(t: number, radius: number) {
  return [round(CX - radius * Math.cos(Math.PI * t)), round(CY - radius * Math.sin(Math.PI * t))] as const;
}

export function ScoreGauge({ value, className = "w-full" }: { value: number; className?: string }) {
  const t = round(scorePosition(value));
  const axis = scoreAxisTicks();
  const ticks = Array.from({ length: 21 }, (_, i) => i / 20);
  const arc = `M${CX - R},${CY} A${R},${R} 0 0 1 ${CX + R},${CY}`;
  return (
    <svg viewBox="0 0 300 176" className={`block ${className}`} aria-hidden="true">
      <path d={arc} fill="none" className="stroke-mist" strokeWidth={18} strokeLinecap="round" />
      <path d={arc} fill="none" className="stroke-indigo-600" strokeWidth={18} strokeLinecap="round"
        pathLength={100} strokeDasharray={`${round(t * 100)} 100`} />
      {ticks.map((tick) => {
        const major = axis.some((a) => Math.abs(a.pos - tick) < 0.026);
        const [x1, y1] = point(tick, R - 18);
        const [x2, y2] = point(tick, R - (major ? 32 : 25));
        return (
          <line key={tick} x1={x1} y1={y1} x2={x2} y2={y2} className={major ? "stroke-ink/60" : "stroke-line"}
            strokeWidth={major ? 3 : 2} strokeLinecap="round" />
        );
      })}
      {axis.map((a) => {
        const [x, y] = point(round(a.pos), R - 48);
        return (
          <text key={a.label} x={x} y={y + 4} textAnchor="middle" className="fill-mist-ink text-[12px] font-semibold max-lg:hidden">
            {a.label}
          </text>
        );
      })}
      <g transform={`rotate(${round(t * 180 - 90)} ${CX} ${CY})`}>
        <path d={`M${CX - 6},${CY} L${CX},${CY - R + 34} L${CX + 6},${CY} Z`} className="fill-ink" />
      </g>
      <circle cx={CX} cy={CY} r={14} className="fill-yellow-400 stroke-white" strokeWidth={5} />
      <circle cx={CX} cy={CY} r={4} className="fill-ink" />
    </svg>
  );
}
