import { Suspense } from "react";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { Game } from "@/components/game/Game";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidPid, PID_COOKIE } from "@/lib/player";
import { getTodayState } from "@/server/game";
import { strings } from "@/lib/strings";

// Same as /oyna, but for the photo-only zor set. Rendered per request (the player id is a cookie).
const NO_PLAYER = "00000000-0000-0000-0000-000000000000";

export async function TodayZorGame() {
  await io(); // getTodayState reads the current time
  const jar = await cookies();
  const raw = jar.get(PID_COOKIE)?.value;
  const state = await getTodayState(createAdminClient(), isValidPid(raw) ? raw : NO_PLAYER, new Date(), "zor");
  // No zor set today: back to the start screen.
  if (state.status !== "live") redirect("/");
  return <Game key={`${state.date}-zor`} initial={state} />;
}

export default function Zor() {
  return (
    <main className="flex-1">
      <Suspense fallback={<p className="px-4 py-16 text-center text-slate-500">{strings.loading}</p>}>
        <TodayZorGame />
      </Suspense>
    </main>
  );
}
