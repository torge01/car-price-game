import { Suspense } from "react";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Game } from "@/components/game/Game";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidPid, PID_COOKIE } from "@/lib/player";
import { getPastDayState } from "@/server/archive";
import { strings } from "@/lib/strings";

// Plays an earlier day's regular set from the archive. Rendered per request (the player id is a cookie).
const NO_PLAYER = "00000000-0000-0000-0000-000000000000";

export async function PastDayGame({ date }: { date: string }) {
  await io(); // getPastDayState reads the current time
  const jar = await cookies();
  const raw = jar.get(PID_COOKIE)?.value;
  const state = await getPastDayState(createAdminClient(), isValidPid(raw) ? raw : NO_PLAYER, date, "regular", new Date());
  // Outside the 30-day window, or no such set: back to the shelf.
  if (!state) redirect("/gecmis");
  return <Game key={`past-${date}-regular`} initial={state} past />;
}

async function Resolved({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  return <PastDayGame date={date} />;
}

export default function GecmisDay({ params }: { params: Promise<{ date: string }> }) {
  return (
    <main className="flex-1">
      <Suspense fallback={<p className="px-4 py-16 text-center text-slate-500">{strings.loading}</p>}>
        <Resolved params={params} />
      </Suspense>
    </main>
  );
}
