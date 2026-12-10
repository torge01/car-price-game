import { strings } from "@/lib/strings";

/** "{n} kişiden {rank}. oldun" with the rank number picked out in indigo. */
export function RankLine({ n, rank, className = "" }: { n: string; rank: number; className?: string }) {
  const [before, after] = strings.rankLine.replace("{n}", n).split("{rank}");
  return (
    <p className={`text-slate-500 ${className}`}>
      {before}
      <b className="text-indigo-600">{rank}</b>
      {after}
    </p>
  );
}
