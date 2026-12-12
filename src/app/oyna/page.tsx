import { Suspense } from "react";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Game } from "@/components/game/Game";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidPid, PID_COOKIE } from "@/lib/player";
import { getTodayState, isSetLive } from "@/server/game";
import { strings } from "@/lib/strings";

// The player id lives in a cookie, so everything below is rendered per request (never cached).
const NO_PLAYER = "00000000-0000-0000-0000-000000000000";

export async function TodayGame() {
  await io(); // getTodayState reads the current time
  const jar = await cookies();
  const raw = jar.get(PID_COOKIE)?.value;
  // The proxy always sets `pid`; if it is somehow missing, show a not-yet-guessed game.
  const state = await getTodayState(createAdminClient(), isValidPid(raw) ? raw : NO_PLAYER);
  // No game today: send the player to the start screen, which says "coming soon".
  if (state.status !== "live") redirect("/");
  // The zor door fails soft: a zor error must never break the regular game.
  let zorOpen = false;
  try {
    zorOpen = await isSetLive(createAdminClient(), state.date, "zor");
  } catch (e) {
    console.error("zor isSetLive failed", e);
  }
  return <Game key={state.date} initial={state} zorOpen={zorOpen} />;
}

export default function Oyna() {
  return (
    <main className="flex-1">
      <Suspense fallback={<p className="px-4 py-16 text-center text-slate-500">{strings.loading}</p>}>
        <TodayGame />
      </Suspense>
    </main>
  );
}
