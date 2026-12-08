import { Suspense } from "react";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { Game } from "@/components/game/Game";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidPid, PID_COOKIE } from "@/lib/player";
import { getTodayState } from "@/server/game";
import { strings } from "@/lib/strings";

// The player id lives in a cookie, so everything below is rendered per request (never cached).
const NO_PLAYER = "00000000-0000-0000-0000-000000000000";

async function TodayGame() {
  await io(); // getTodayState reads the current time
  const jar = await cookies();
  const raw = jar.get(PID_COOKIE)?.value;
  // The proxy always sets `pid`; if it is somehow missing, show a not-yet-guessed game.
  const state = await getTodayState(createAdminClient(), isValidPid(raw) ? raw : NO_PLAYER);
  return <Game key={state.date} initial={state} />;
}

export default function Home() {
  return (
    <main className="flex-1">
      <Suspense fallback={<p className="px-4 py-16 text-center text-neutral-500">{strings.loading}</p>}>
        <TodayGame />
      </Suspense>
    </main>
  );
}
