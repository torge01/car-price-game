import { strings } from "@/lib/strings";

type Props = {
  title: string;
  bins: number[];
  dots: number[] | null;
  youPos: number;
  answerPos?: number;
  leftLabel: string;
  centerLabel?: string;
  centerSubLabel?: string;
  rightLabel: string;
};

const W = 300;
const H = 150;
const TAG_H = 22;
const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);

export function Histogram({ title, bins, dots, youPos, answerPos, leftLabel, centerLabel, centerSubLabel, rightLabel }: Props) {
  const you = clamp01(youPos) * W;
  const tagW = 40;
  const tagX = Math.min(W - tagW / 2, Math.max(tagW / 2, you));
  const max = Math.max(1, ...bins);
  const gap = 3;
  const bw = bins.length ? (W - gap * (bins.length - 1)) / bins.length : 0;
  const chartH = H - TAG_H;

  return (
    <section className="bg-[#5bbf84] px-4 pb-3.5 pt-[18px] text-white">
      <h5 className="mb-3.5 text-[11px] font-bold tracking-[0.18em] opacity-90">{title}</h5>
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${strings.histogramLabel}: ${title}`}>
        <title>{title}</title>
        {dots === null
          ? bins.map((b, i) => {
              const h = (b / max) * (chartH - 6);
              return (
                <rect key={i} className="bar" x={i * (bw + gap)} y={H - h} width={bw} height={h} rx={2} fill="#fff" fillOpacity={0.35} />
              );
            })
          : dots.map((p, i) => (
              <circle key={i} className="dot" cx={clamp01(p) * W} cy={H - 8 - ((i * 7) % 5) * 12} r={4} fill="#fff" fillOpacity={0.6} />
            ))}
        {answerPos !== undefined && (
          <line className="answer" x1={clamp01(answerPos) * W} x2={clamp01(answerPos) * W} y1={TAG_H} y2={H} stroke="#fff" strokeWidth={2} strokeDasharray="5 4" />
        )}
        <line className="you" x1={you} x2={you} y1={TAG_H} y2={H} stroke="#f2d65c" strokeWidth={3} />
        <rect x={tagX - tagW / 2} y={0} width={tagW} height={18} rx={6} fill="#f2d65c" />
        <text x={tagX} y={13} textAnchor="middle" fontSize={11} fontWeight={800} fill="#222">{strings.sen}</text>
      </svg>
      <div className="mt-1.5 flex items-start justify-between text-[11px] font-bold opacity-90">
        <span>{leftLabel}</span>
        {(centerLabel || centerSubLabel) && (
          <span className="text-center">
            {centerLabel}
            {centerSubLabel && <span className="block text-[10px] tracking-widest opacity-70">{centerSubLabel}</span>}
          </span>
        )}
        <span>{rightLabel}</span>
      </div>
    </section>
  );
}
