import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAdminEmail } from "@/lib/supabase/auth";
import { addDays, istanbulDate } from "@/lib/day";
import { listDrafts, listScheduledCars, listUpcoming } from "@/server/admin/cars";
import { mosaicStatus } from "@/server/mosaic/build";
import { buildMissingLater } from "@/server/mosaic/refresh";
import { Recent, Schedule } from "@/components/admin/Schedule";
import { strings } from "@/lib/strings";

/** Missing day mosaics are built after the page is sent (see buildMissingLater), within this limit. */
export const maxDuration = 60;

async function Overview() {
  await io(); // reads the current time and the signed-in session
  if (!(await getAdminEmail())) redirect("/admin/login");
  const db = createAdminClient();
  const today = istanbulDate();
  const [days, upcomingCars, recentCars, drafts] = await Promise.all([
    listUpcoming(db, today, 14),
    listScheduledCars(db, today, addDays(today, 13)),
    listScheduledCars(db, addDays(today, -7), addDays(today, -1)),
    listDrafts(db),
  ]);
  const mosaics = await mosaicStatus(db, days.filter((d) => d.live).map((d) => d.date));
  buildMissingLater(mosaics);

  return (
    <>
      <section>
        <h2 className="mb-2 text-lg font-semibold">{strings.admin.schedule}</h2>
        <Schedule days={days} cars={upcomingCars} mosaics={mosaics} />
      </section>
      <section>
        <h2 className="mb-2 text-lg font-semibold">{strings.admin.recent}</h2>
        <Recent cars={recentCars} />
      </section>
      <section>
        <h2 className="mb-2 text-lg font-semibold">{strings.admin.drafts}</h2>
        {drafts.length === 0 ? (
          <p className="text-neutral-500">{strings.admin.noDrafts}</p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200 bg-white">
            {drafts.map((d) => (
              <li key={d.id}>
                <Link href={`/admin/cars/${d.id}`} className="block px-4 py-3 hover:bg-neutral-50">
                  {d.title || strings.admin.untitled}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function AdminHome() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{strings.admin.title}</h1>
        <Link href="/admin/new" className="rounded-lg bg-emerald-600 px-4 py-2 font-semibold text-white">
          {strings.admin.newCar}
        </Link>
      </header>
      <Suspense fallback={<p className="text-neutral-500">{strings.loading}</p>}>
        <Overview />
      </Suspense>
    </main>
  );
}
