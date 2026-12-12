import { strings } from "@/lib/strings";

/** "{n} kişiden {rank}. oldun" with the rank number picked out (indigo on grey text, or bold only when `pill`). */
export function RankLine({ n, rank, className = "", pill = false, template = strings.rankLine }: { n: string; rank: number; className?: string; pill?: boolean; template?: string }) {
  const [before, rest] = template.replace("{n}", n).split("{rank}");
  // In the pill style the ordinal dot ("8.") belongs with the number, as in the owner's design.
  const dot = pill && rest.startsWith(".") ? "." : "";
  const after = dot ? rest.slice(1) : rest;
  return (
    <p className={`${pill ? "" : "text-slate-500"} ${className}`}>
      {before}
      <b className={pill ? "font-bold" : "text-indigo-600"}>{rank}{dot}</b>
      {after}
    </p>
  );
}
