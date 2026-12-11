import { useId } from "react";
import { strings } from "@/lib/strings";
import { formatMultiplier } from "@/lib/format";
import { scoreAxisTicks } from "@/lib/axis";
import { sigmaFor, smoothBins } from "@/lib/hill";

const W = 320;
const H = 120;
const pct = (v: number) => `${v.toFixed(2)}%`;
const r1 = (v: number) => (Math.round(v * 10) / 10).toFixed(1);

/** Line along the top of the hill and the closed area under it, edge to edge. */
function hillShape(bins: number[], players: number) {
  const h = smoothBins(bins, sigmaFor(players));
  const n = h.length;
  const ys = h.map((v) => H - v * H * 0.92);
  const pts = [`0,${r1(ys[0])}`, ...ys.map((y, i) => `${r1(((i + 0.5) / n) * W)},${r1(y)}`), `${W},${r1(ys[n - 1])}`];
  return { line: `M${pts.join(" L")}`, area: `M0,${H} L${pts.join(" L")} L${W},${H} Z` };
}

type Props = { bins: number[] | null; youPos: number; score: number; players: number };

// Dark colours to match the owner's v0 results screen (Chat 12); v0 left this chart's spot as a placeholder.
/** All players' daily scores as a hill, everyone better than you shaded, with your yellow pin. */
export function ScoreHill({ bins, youPos, score, players }: Props) {
  const clipId = `better-${useId().replace(/:/g, "")}`;
  const you = Math.round(Math.min(1, Math.max(0, youPos)) * 10000) / 10000;
  const shape = bins && bins.length > 0 ? hillShape(bins, players) : null;
  const axis = scoreAxisTicks();
  const last = axis.length - 1;
  const label = strings.hillAriaDay.replace("{n}", players.toLocaleString("tr-TR")).replace("{s}", formatMultiplier(score));

  return (
    <figure className="flex w-full flex-col">
      <figcaption className="flex items-center justify-between gap-2 text-[10px] font-medium text-indigo-300 lg:text-xs">
        {/* Nothing is shaded without a hill, or when nobody did better: then the caption would describe nothing. */}
        {shape && you > 0 ? (
          <p className="flex items-center gap-1.5">
            <span className="size-2.5 shrink-0 rounded-[3px] bg-indigo-200 shadow-[0_0_8px_1px_#a5b4fc]" />
            {strings.bandCaptionDay}
          </p>
        ) : (
          <span />
        )}
        <span>{strings.worseHint} →</span>
      </figcaption>

      <div className="relative flex min-h-0 flex-1 flex-col pt-7 lg:pt-9">
        <div className="relative min-h-24 flex-1">
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 block h-full w-full overflow-visible"
            role="img" aria-label={label}>
            <title>{label}</title>
            <defs>
              <clipPath id={clipId}>
                <rect x="0" y="0" width={r1(you * W)} height={H} />
              </clipPath>
            </defs>
            {axis.slice(1, last).map((a) => (
              <line key={a.label} className="gridline stroke-white/10" x1={r1(a.pos * W)} x2={r1(a.pos * W)} y1={0} y2={H}
                strokeDasharray="3 5" vectorEffect="non-scaling-stroke" />
            ))}
            {shape && (
              <>
                <path className="hill fill-indigo-300/15" d={shape.area} />
                <path className="band fill-indigo-200/60" d={shape.area} clipPath={`url(#${clipId})`} />
                <path className="hill-line fx-draw stroke-indigo-300" d={shape.line} fill="none" strokeWidth={2.5}
                  strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              </>
            )}
          </svg>
        </div>

        <div className="relative h-1 rounded-full bg-white/10 lg:h-1.5">
          <div className="absolute inset-y-0 left-0 rounded-full bg-indigo-200" style={{ width: pct(you * 100) }} />
        </div>

        <div className="you pointer-events-none absolute inset-y-0 flex -translate-x-1/2 flex-col items-center" style={{ left: pct(you * 100) }}
          aria-hidden="true">
          <span className="fx-pin whitespace-nowrap rounded-full bg-yellow-400 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-ink shadow-soft lg:px-3 lg:py-1 lg:text-sm">
            {strings.sen} {formatMultiplier(score)}
          </span>
          <span className="w-0.5 flex-1 bg-yellow-400" />
          <span className="-mb-1 size-3 rounded-full bg-yellow-400 shadow-soft ring-2 ring-night lg:-mb-[5px] lg:size-4 lg:ring-4" />
        </div>
      </div>

      <div className="relative mt-1.5 h-3.5 text-[10px] font-semibold tabular-nums lg:mt-2 lg:h-4 lg:text-xs text-indigo-300" aria-hidden="true">
        {axis.map((a, i) => (
          <span key={a.label}
            className={`absolute ${i === 0 ? "left-0" : ""} ${i === last ? "right-0" : ""} ${i > 0 && i < last ? "-translate-x-1/2" : ""}`}
            style={i > 0 && i < last ? { left: pct(a.pos * 100) } : undefined}>
            {a.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
