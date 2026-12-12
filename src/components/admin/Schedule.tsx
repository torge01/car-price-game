import Link from "next/link";
import { strings } from "@/lib/strings";
import { CARS_PER_DAY, type ScheduledCar, type UpcomingDay } from "@/server/admin/cars";
import { MosaicRebuild } from "./MosaicRebuild";

const a = strings.admin;

const BADGE = {
  draft: { text: a.badgeDraft, cls: "bg-neutral-200 text-neutral-700" },
  approved: { text: a.badgeApproved, cls: "bg-emerald-100 text-emerald-800" },
  pulled: { text: a.badgePulled, cls: "bg-red-100 text-red-800" },
} as const;

function CarLink({ car }: { car: ScheduledCar }) {
  const badge = BADGE[car.status];
  return (
    <li>
      <Link href={`/admin/cars/${car.id}`} className="flex items-center gap-2 px-4 py-2 text-sm hover:bg-neutral-50">
        <span className="w-4 shrink-0 tabular-nums text-neutral-500">{car.position ?? "–"}</span>
        <span className="min-w-0 flex-1 truncate">{car.title || a.untitled}</span>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${badge.cls}`}>{badge.text}</span>
      </Link>
    </li>
  );
}

export type DayMosaicStatus = { ready: boolean; url: string | null };

/** The day's start-screen mosaic as players will see it on a phone, so the owner can check it before the day. */
function DayMosaic({ date, status }: { date: string; status: DayMosaicStatus }) {
  return (
    <div className="flex items-center gap-3 px-4 pb-3">
      {status.ready && status.url ? (
        <a href={status.url} target="_blank" rel="noreferrer" className="shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element -- a stored image shown as is */}
          <img src={status.url} alt={a.mosaicAlt.replace("{date}", date)} width={72} height={157}
            className="h-auto w-[72px] rounded-md border border-neutral-200" loading="lazy" />
        </a>
      ) : (
        <span className="text-sm text-neutral-500">{a.mosaicPending}</span>
      )}
      <MosaicRebuild date={date} />
    </div>
  );
}

export function Schedule({ days, cars, mosaics = {} }: { days: UpcomingDay[]; cars: ScheduledCar[]; mosaics?: Record<string, DayMosaicStatus> }) {
  return (
    <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
      {days.map((d) => {
        const dayCars = cars.filter((c) => c.playDate === d.date);
        const groups = [
          { mode: "regular", label: a.modeRegular, items: dayCars.filter((c) => c.mode === "regular") },
          { mode: "zor", label: a.modeZor, items: dayCars.filter((c) => c.mode === "zor") },
        ].filter((g) => g.items.length > 0);
        return (
          <li key={d.date} className={d.live ? "bg-emerald-50 text-emerald-900" : ""}>
            <div className="flex items-center justify-between px-4 py-3">
              <time dateTime={d.date} className="font-medium tabular-nums">{d.date}</time>
              <span className="tabular-nums">
                {d.filled}/{CARS_PER_DAY}
                {d.live && <span className="ml-2 text-sm font-semibold">{a.live}</span>}
                <span className="ml-3 text-sm text-neutral-600">{a.modeZor} {d.zorFilled}/{CARS_PER_DAY}</span>
              </span>
            </div>
            {groups.map((g) => (
              <div key={g.mode} className="pb-1 text-neutral-900">
                <h3 className="px-4 pt-1 text-xs font-bold uppercase text-neutral-500">{g.label}</h3>
                <ul>{g.items.map((c) => <CarLink key={c.id} car={c} />)}</ul>
              </div>
            ))}
            {mosaics[d.date] && <DayMosaic date={d.date} status={mosaics[d.date]} />}
          </li>
        );
      })}
    </ul>
  );
}

/** Recently played days (newest first), so a played or pulled car can still be opened. */
export function Recent({ cars }: { cars: ScheduledCar[] }) {
  if (cars.length === 0) return <p className="text-neutral-500">{a.noRecent}</p>;
  const dates = [...new Set(cars.map((c) => c.playDate))].sort().reverse();
  return (
    <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
      {dates.map((date) => (
        <li key={date}>
          <time dateTime={date} className="block px-4 pt-3 font-medium tabular-nums">{date}</time>
          <ul className="pb-1">{cars.filter((c) => c.playDate === date).map((c) => <CarLink key={c.id} car={c} />)}</ul>
        </li>
      ))}
    </ul>
  );
}
