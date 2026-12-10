import { useId } from "react";
import { smoothBins, hillPath } from "@/lib/hill";

/** A labelled mark on the bottom axis. pos is 0..1 across the chart. */
export type AxisTick = { pos: number; label: string; strong?: boolean };

type Props = {
  bins: number[] | null;
  dots: number[] | null;
  youPos: number;
  /** Text in the yellow pin above the hill, e.g. "Sen · 2 mn". */
  youLabel: string;
  answerPos?: number;
  band: [number, number] | null;
  ticks: AxisTick[];
  /** Where the best result sits on the axis; the axis bar is darkest there. */
  best: "left" | "center";
  leftHint: string;
  rightHint: string;
  caption: string | null;
  ariaLabel: string;
};

const W = 300;
const TAG_Y = 2;
const TAG_H = 18;
const BASE_Y = 104;
const HILL_H = 68;
const TICK_LABEL_Y = BASE_Y + 18;
const H = BASE_Y + 26;
const HINT_W = 52;
const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);
// Tick positions come from logarithms, which can differ in the last digit between server and browser; round so the
// server HTML and the browser agree.
const tickX = (pos: number) => Math.round(clamp01(pos) * W * 10) / 10;
// Rough width of bold 10.5px text, enough to size the pin and keep it inside the chart.
const textWidth = (s: string) => s.length * 6.2 + 14;

export function HillChart({
  bins, dots, youPos, youLabel, answerPos, band, ticks, best, leftHint, rightHint, caption, ariaLabel,
}: Props) {
  const you = clamp01(youPos) * W;
  const tagW = textWidth(youLabel);
  const tagX = Math.min(W - tagW / 2, Math.max(tagW / 2, you));
  const d = bins && bins.length > 0 ? hillPath(smoothBins(bins), W, BASE_Y, HILL_H) : null;
  // Open path along the top of the hill only (drops the closing baseline and side edges of the fill path).
  const outline = d ? ["M" + d.split(" ")[1].slice(1), ...d.split(" ").slice(2, -2)].join(" ") : null;
  const answer = answerPos === undefined ? null : clamp01(answerPos) * W;
  const uid = useId();
  const clipId = `${uid}-band`;
  const gradId = `${uid}-axis`;
  const b0 = band ? clamp01(band[0]) : 0;
  const bandW = band ? Math.max(0, (clamp01(band[1]) - b0) * W) : 0;
  // A zero-width band (the player is the best, or exactly in the middle) has nothing to describe, so no caption.
  const showCaption = caption && !(band && bandW === 0);
  // The corner hints share the top row with the pin; drop one when the pin covers it.
  const showLeftHint = tagX - tagW / 2 > HINT_W;
  const showRightHint = tagX + tagW / 2 < W - HINT_W;
  const stops = best === "center"
    ? [[0, "#e2e8f0"], [0.5, "#4f46e5"], [1, "#e2e8f0"]]
    : [[0, "#4f46e5"], [1, "#e2e8f0"]];

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full overflow-visible" role="img" aria-label={ariaLabel}>
        <title>{ariaLabel}</title>
        <defs>
          <linearGradient id={gradId} x1="0" x2="1" y1="0" y2="0">
            {stops.map(([o, c]) => <stop key={o} offset={o} stopColor={c as string} />)}
          </linearGradient>
        </defs>

        {showLeftHint && (
          <text className="hint" x={0} y={TAG_Y + 13} fontSize={10} fontWeight={700} fill="#94a3b8">← {leftHint}</text>
        )}
        {showRightHint && (
          <text className="hint" x={W} y={TAG_Y + 13} textAnchor="end" fontSize={10} fontWeight={700} fill="#94a3b8">{rightHint} →</text>
        )}

        {ticks.map((t) => (
          <line key={`g${t.pos}`} className="gridline" x1={tickX(t.pos)} x2={tickX(t.pos)} y1={BASE_Y - HILL_H} y2={BASE_Y}
            stroke="#e2e8f0" strokeWidth={1} strokeDasharray="2 3" />
        ))}

        {d && <path className="hill" d={d} fill="#e0e7ff" />}
        {d && band && bandW > 0 && (
          <>
            <clipPath id={clipId}>
              <rect x={b0 * W} y={0} width={bandW} height={H} />
            </clipPath>
            <path className="band" d={d} fill="#a5b4fc" clipPath={`url(#${clipId})`} />
          </>
        )}
        {d && <path className="hill-line" d={outline ?? d} fill="none" stroke="#4f46e5" strokeWidth={2} strokeLinejoin="round" />}
        {!d && band && bandW > 0 && (
          <rect className="band" x={b0 * W} y={BASE_Y - 7} width={bandW} height={7} rx={3} fill="#a5b4fc" />
        )}

        {answer !== null && (
          <line className="answer" x1={answer} x2={answer} y1={BASE_Y - HILL_H - 6} y2={BASE_Y + 4} stroke="#312e81" strokeWidth={2.5} />
        )}

        <rect className="axis" x={0} y={BASE_Y - 2} width={W} height={4} rx={2} fill={`url(#${gradId})`} />
        {ticks.map((t) => {
          const x = tickX(t.pos);
          const anchor = t.pos <= 0 ? "start" : t.pos >= 1 ? "end" : "middle";
          return (
            <g key={`t${t.pos}`} className="tick">
              <line x1={x} x2={x} y1={BASE_Y + 2} y2={BASE_Y + 6} stroke="#94a3b8" strokeWidth={1} />
              <text x={x} y={TICK_LABEL_Y} textAnchor={anchor} fontSize={t.strong ? 11.5 : 10.5}
                fontWeight={t.strong ? 800 : 600} fill={t.strong ? "#312e81" : "#64748b"}>
                {t.label}
              </text>
            </g>
          );
        })}

        {dots?.map((p, i) => (
          <circle key={i} className="dot" cx={clamp01(p) * W} cy={BASE_Y} r={3.5} fill="#64748b" fillOpacity={0.35} />
        ))}

        <line className="you-stem" x1={you} x2={you} y1={TAG_Y + TAG_H} y2={BASE_Y} stroke="#ca8a04" strokeWidth={1.5} />
        <circle className="you" cx={you} cy={BASE_Y} r={6.5} fill="#facc15" stroke="#fff" strokeWidth={2} />
        <rect className="you-tag" x={tagX - tagW / 2} y={TAG_Y} width={tagW} height={TAG_H} rx={9} fill="#facc15" stroke="#ca8a04" strokeWidth={1} />
        <text x={tagX} y={TAG_Y + 13} textAnchor="middle" fontSize={10.5} fontWeight={800} fill="#1e293b">{youLabel}</text>
      </svg>
      {showCaption && (
        <p className="mt-3 flex items-center gap-2 text-sm text-slate-500">
          <span aria-hidden className="inline-block h-3 w-3 shrink-0 rounded-sm bg-indigo-300" />
          {caption}
        </p>
      )}
    </div>
  );
}
