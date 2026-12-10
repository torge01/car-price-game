import { useId } from "react";
import { strings } from "@/lib/strings";
import { smoothBins, hillPath } from "@/lib/hill";

type Props = {
  bins: number[] | null;
  dots: number[] | null;
  youPos: number;
  answerPos?: number;
  band: [number, number] | null;
  leftLabel: string;
  rightLabel: string;
  caption: string | null;
  ariaLabel: string;
};

const W = 300;
const H = 132;
const BASE_Y = 100;
const HILL_H = 70;
const TAG_W = 40;
const TAG_H = 18;
const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);

export function HillChart({ bins, dots, youPos, answerPos, band, leftLabel, rightLabel, caption, ariaLabel }: Props) {
  const you = clamp01(youPos) * W;
  const tagX = Math.min(W - TAG_W / 2, Math.max(TAG_W / 2, you));
  const d = bins && bins.length > 0 ? hillPath(smoothBins(bins), W, BASE_Y, HILL_H) : null;
  // Open path along the top of the hill only (drops the closing baseline and side edges of the fill path).
  const outline = d ? ["M" + d.split(" ")[1].slice(1), ...d.split(" ").slice(2, -2)].join(" ") : null;
  const answer = answerPos === undefined ? null : clamp01(answerPos) * W;
  const clipId = useId();
  const b0 = band ? clamp01(band[0]) : 0;
  const bandW = band ? Math.max(0, (clamp01(band[1]) - b0) * W) : 0;
  // A zero-width band (the player is the best, or exactly in the middle) has nothing to describe, so no caption.
  const showCaption = caption && !(band && bandW === 0);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={ariaLabel}>
        <title>{ariaLabel}</title>
        {d && <path className="hill" d={d} fill="#e0e7ff" />}
        {d && band && bandW > 0 && (
          <>
            <clipPath id={clipId}>
              <rect x={b0 * W} y={0} width={bandW} height={H} />
            </clipPath>
            <path className="band" d={d} fill="#a5b4fc" clipPath={`url(#${clipId})`} />
          </>
        )}
        {d && <path className="outline" d={outline ?? d} fill="none" stroke="#4f46e5" strokeWidth={2} strokeLinejoin="round" />}
        <line x1={0} x2={W} y1={BASE_Y} y2={BASE_Y} stroke="#cbd5e1" strokeWidth={1.5} />
        {!d && band && bandW > 0 && (
          <rect className="band" x={b0 * W} y={BASE_Y - 5} width={bandW} height={10} rx={5} fill="#a5b4fc" />
        )}
        {dots?.map((p, i) => (
          <circle key={i} className="dot" cx={clamp01(p) * W} cy={BASE_Y} r={3.5} fill="#64748b" fillOpacity={0.35} />
        ))}
        {answer !== null && (
          <>
            <line className="answer" x1={answer} x2={answer} y1={14} y2={BASE_Y} stroke="#312e81" strokeWidth={2.5} />
            <text x={Math.min(W - 20, Math.max(20, answer))} y={9} textAnchor="middle" fontSize={10} fontWeight={800} fill="#312e81">
              {strings.cevapLabel}
            </text>
          </>
        )}
        <circle className="you" cx={you} cy={BASE_Y} r={8} fill="#facc15" stroke="#fff" strokeWidth={2} />
        <rect className="you-tag" x={tagX - TAG_W / 2} y={BASE_Y + 10} width={TAG_W} height={TAG_H} rx={6} fill="#facc15" stroke="#ca8a04" strokeWidth={1} />
        <text x={tagX} y={BASE_Y + 10 + 13} textAnchor="middle" fontSize={11} fontWeight={800} fill="#1e293b">{strings.sen}</text>
      </svg>
      <div className="mt-1 flex items-start justify-between text-sm font-semibold text-slate-500">
        <span>{leftLabel}</span>
        <span>{rightLabel}</span>
      </div>
      {showCaption && (
        <p className="mt-2 flex items-center gap-2 text-sm text-slate-500">
          <span aria-hidden className="inline-block h-3 w-3 shrink-0 rounded-sm bg-indigo-300" />
          {caption}
        </p>
      )}
    </div>
  );
}
