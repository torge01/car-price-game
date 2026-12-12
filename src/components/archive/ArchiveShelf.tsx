import Link from "next/link";
import type { ShelfDay, ShelfSet } from "@/lib/types";
import { strings } from "@/lib/strings";
import { formatDotDate, formatMultiplier, raceNumber } from "@/lib/format";
import { TopBar } from "@/components/game/TopBar";
import { HardModeTag } from "@/components/game/CautionSign";

const row = "flex h-12 items-center justify-between gap-3 rounded-2xl bg-white/5 px-4 text-sm text-white transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-yellow-400/40";

function Right({ set }: { set: ShelfSet }) {
  if (set.status === "finished") return <span className="font-bold text-yellow-400">{formatMultiplier(set.score)}</span>;
  if (set.status === "progress") return <span className="text-indigo-100">{`${strings.archiveContinue} · ${set.done} / ${set.total}`}</span>;
  return <span className="font-bold text-indigo-100">{strings.archivePlay}</span>;
}

export function ArchiveShelf({ days }: { days: ShelfDay[] }) {
  return (
    <div className="flex min-h-dvh flex-col bg-night text-white">
      <TopBar label={strings.archiveTitle} gear={null} />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-4 px-4 py-6">
        {days.length === 0 && <p className="py-10 text-center text-indigo-200/70">{strings.archiveEmpty}</p>}
        {days.map((d) => (
          <section key={d.date} className="flex flex-col gap-2 rounded-3xl border border-hairline bg-panel p-4">
            <h2 className="text-sm font-bold text-indigo-100">{`${formatDotDate(d.date)} · ${strings.race} ${raceNumber(d.date)}`}</h2>
            {d.regular && (
              <Link href={`/gecmis/${d.date}`} className={row}>
                <span className="font-bold">{strings.archiveRegular}</span>
                <Right set={d.regular} />
              </Link>
            )}
            {d.zor && (
              <Link href={`/gecmis/${d.date}/zor`} className={row}>
                <HardModeTag label={strings.zorTag} small />
                <Right set={d.zor} />
              </Link>
            )}
          </section>
        ))}
        <Link href="/" className="mt-2 self-center text-sm text-indigo-200 underline underline-offset-4">{strings.anaSayfa}</Link>
      </main>
    </div>
  );
}
