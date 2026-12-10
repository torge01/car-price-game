import { strings } from "@/lib/strings";

/** "{n} kişiden {rank}. oldun" with the rank number picked out (indigo on grey text, or bold only when `pill`). */
export function RankLine({ n, rank, className = "", pill = false }: { n: string; rank: number; className?: string; pill?: boolean }) {
  const [before, after] = strings.rankLine.replace("{n}", n).split("{rank}");
  return (
    <p className={`${pill ? "" : "text-slate-500"} ${className}`}>
      {before}
      <b className={pill ? "font-bold" : "text-indigo-600"}>{rank}</b>
      {after}
    </p>
  );
}
