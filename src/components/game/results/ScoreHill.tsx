import { useId } from "react";
import { strings } from "@/lib/strings";
import { formatMultiplier } from "@/lib/format";
import { scoreAxisTicks } from "@/lib/axis";
import { sigmaFor, smoothBins } from "@/lib/hill";

// From the owner's v0 design (branch v0/guess-screen-gearbox, "score distribution", Chat 12): everyone's daily score
// as a lilac hill from ×1 to ×3+ (log scale). The part left of you, the players who beat you, glows; a gold pin and
// "Sen ×1,31" mark you. The chart wipes in from the left after the score card reveals (--chart-delay on the parent).
// v0 drew from sample numbers; here the hill comes from the server's bins.
const W = 300;
const H = 100;
const PEAK = 6;

const toPct = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;

/** A smooth curve through the points (Catmull-Rom as Bézier), kept inside the chart. */
function smoothPath(pts: [number, number][]) {
  const clampY = (y: number) => Math.min(Math.max(y, 0), H);
  let d = `M${pts[0][0].toFixed(2)},${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1y = clampY(p1[1] + (p2[1] - p0[1]) / 6);
    const c2y = clampY(p2[1] - (p3[1] - p1[1]) / 6);
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(2)},${c1y.toFixed(2)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(2)},${c2y.toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}`;
  }
  return d;
}

/** Line along the top of the hill and the closed area under it, edge to edge. */
function hillShape(bins: number[], players: number) {
  const h = smoothBins(bins, sigmaFor(players));
  const max = Math.max(...h, 1e-9);
  const n = h.length;
  const ys = h.map((v) => H - (v / max) * (H - PEAK));
  const pts: [number, number][] = [[0, ys[0]], ...ys.map((y, i): [number, number] => [((i + 0.5) / n) * W, y]), [W, ys[n - 1]]];
  const line = smoothPath(pts);
  return { line, area: `${line} L${W},${H} L0,${H} Z` };
}

type Props = { bins: number[] | null; youPos: number; score: number; players: number };

export function ScoreHill({ bins, youPos, score, players }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const you = Math.round(Math.min(1, Math.max(0, youPos)) * 10000) / 10000;
  const shape = bins && bins.length > 0 && bins.some((b) => b > 0) ? hillShape(bins, players) : null;
  const axis = scoreAxisTicks();
  const last = axis.length - 1;
  const xPlayer = Math.round(W * you * 100) / 100;
  const pillLeft = Math.min(0.86, Math.max(0.14, you));
  const label = strings.hillAriaDay.replace("{n}", players.toLocaleString("tr-TR")).replace("{s}", formatMultiplier(score));
  const ids = { fill: `sd-fill-${uid}`, band: `sd-band-${uid}`, clip: `sd-clip-${uid}`, glow: `sd-glow-${uid}` };

  return (
    <figure className="flex min-h-0 w-full flex-1 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2 text-xs leading-relaxed text-indigo-300">
        {/* Nothing glows without a hill, or when nobody did better: then the caption would describe nothing. */}
        {shape && you > 0 ? (
          <figcaption className="flex items-center gap-1.5 font-semibold text-indigo-200">
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px] bg-indigo-200 shadow-[0_0_10px_1px_#a5b4fc]" />
            {strings.bandCaptionDay}
          </figcaption>
        ) : (
          <span />
        )}
        <span className="shrink-0">{strings.worseHint} →</span>
      </div>

      {/* The drawing is pinned to this box's edges instead of "h-full": a percentage height has nothing to resolve
          against in this flex column, and on phones the curve collapsed to 0 px (owner's screenshot, Chat 13). */}
      <div className="relative min-h-16 flex-1" role="img" aria-label={label}>
        <div className="absolute inset-x-0 bottom-0 top-6">
          {axis.slice(1, last).map((a) => (
            <span key={a.label} aria-hidden="true" className="gridline absolute inset-y-0 border-l border-dashed border-white/15"
              style={{ left: toPct(a.pos) }} />
          ))}

          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="chart-wipe absolute inset-0 block h-full w-full overflow-visible"
            aria-hidden="true">
            <defs>
              <linearGradient id={ids.fill} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#a5b4fc" stopOpacity="0.3" />
                <stop offset="1" stopColor="#a5b4fc" stopOpacity="0.03" />
              </linearGradient>
              <linearGradient id={ids.band} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#c7d2fe" stopOpacity="0.85" />
                <stop offset="1" stopColor="#a5b4fc" stopOpacity="0.35" />
              </linearGradient>
              <clipPath id={ids.clip}>
                <rect x={0} y={0} width={Math.max(xPlayer, 0.5)} height={H} />
              </clipPath>
              <filter id={ids.glow} x="-20%" y="-30%" width="140%" height="160%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {shape && (
              <>
                <path className="hill chart-fade" d={shape.area} fill={`url(#${ids.fill})`} />
                <path className="hill-line" d={shape.line} fill="none" stroke="#a5b4fc" strokeWidth={2} strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke" />
                <g className="chart-band" clipPath={`url(#${ids.clip})`}>
                  <g filter={`url(#${ids.glow})`}>
                    <path className="band" d={shape.area} fill={`url(#${ids.band})`} />
                    <path d={shape.line} fill="none" stroke="#c7d2fe" strokeWidth={2.25} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                  </g>
                </g>
              </>
            )}

            <line x1={0} x2={W} y1={H} y2={H} stroke="rgb(255 255 255 / 0.16)" strokeWidth={1.25} vectorEffect="non-scaling-stroke" />
            <line x1={0} x2={xPlayer} y1={H} y2={H} stroke="#c7d2fe" strokeWidth={3.5} strokeLinecap="round" vectorEffect="non-scaling-stroke"
              className="chart-band" />
          </svg>

          <span aria-hidden="true" className="chart-pin absolute -top-2 bottom-0 w-[1.5px] -translate-x-1/2 bg-yellow-400"
            style={{ left: toPct(you) }} />
          <span aria-hidden="true"
            className="you chart-pin absolute bottom-0 size-3 -translate-x-1/2 translate-y-1/2 rounded-full border-2 border-white bg-yellow-400"
            style={{ left: toPct(you) }} />
        </div>

        <span aria-hidden="true"
          className="chart-pop absolute top-0 -translate-x-1/2 whitespace-nowrap rounded-full bg-yellow-400 px-3 py-0.5 text-xs font-bold tabular-nums text-ink shadow-[0_6px_18px_-6px_#facc15]"
          style={{ left: toPct(pillLeft) }}>
          {strings.sen} {formatMultiplier(score)}
        </span>
      </div>

      <div aria-hidden="true" className="relative h-4 text-[11px] font-semibold tabular-nums text-indigo-300">
        {axis.map((a, i) => (
          <span key={a.label} className={`absolute top-0.5 ${i === 0 ? "" : i === last ? "-translate-x-full" : "-translate-x-1/2"}`}
            style={{ left: toPct(a.pos) }}>
            {a.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
