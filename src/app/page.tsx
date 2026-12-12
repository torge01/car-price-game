import { Suspense } from "react";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { StartScreen } from "@/components/game/StartScreen";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidPid, PID_COOKIE } from "@/lib/player";
import { getTodayState } from "@/server/game";
import { zorDoor } from "@/lib/zorDoor";
import { strings } from "@/lib/strings";

// The player id lives in a cookie, so everything below is rendered per request (never cached).
const NO_PLAYER = "00000000-0000-0000-0000-000000000000";

export async function TodayStart() {
  await io(); // getTodayState reads the current time
  const jar = await cookies();
  const raw = jar.get(PID_COOKIE)?.value;
  const db = createAdminClient();
  const pid = isValidPid(raw) ? raw : NO_PLAYER;
  const now = new Date(); // one clock for both doors
  // The zor door fails soft: a zor error must never take down the regular entrance.
  const zorPromise = getTodayState(db, pid, now, "zor").then(
    (zorState) => zorDoor(zorState),
    (e): ReturnType<typeof zorDoor> => {
      console.error("zor state failed", e);
      return { status: "none" };
    },
  );
  const [state, zor] = await Promise.all([getTodayState(db, pid, now), zorPromise]);
  return <StartScreen state={state} zor={zor} />;
}

export default function Home() {
  return (
    <main className="flex-1">
      <Suspense fallback={<p className="px-4 py-16 text-center text-slate-500">{strings.loading}</p>}>
        <TodayStart />
      </Suspense>
    </main>
  );
}
