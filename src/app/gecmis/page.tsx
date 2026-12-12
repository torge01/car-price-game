import { Suspense } from "react";
import { cookies } from "next/headers";
import { io } from "next/cache";
import { ArchiveShelf } from "@/components/archive/ArchiveShelf";
import { createAdminClient } from "@/lib/supabase/admin";
import { isValidPid, PID_COOKIE } from "@/lib/player";
import { getArchiveShelf } from "@/server/archive";
import { strings } from "@/lib/strings";

// The shelf of the last 30 days. Rendered per request (the player id is a cookie).
const NO_PLAYER = "00000000-0000-0000-0000-000000000000";

export async function ArchiveShelfPage() {
  await io(); // getArchiveShelf reads the current time
  const jar = await cookies();
  const raw = jar.get(PID_COOKIE)?.value;
  const days = await getArchiveShelf(createAdminClient(), isValidPid(raw) ? raw : NO_PLAYER, new Date());
  return <ArchiveShelf days={days} />;
}

export default function ArchivePage() {
  return (
    <Suspense fallback={<p className="px-4 py-16 text-center text-slate-500">{strings.loading}</p>}>
      <ArchiveShelfPage />
    </Suspense>
  );
}
