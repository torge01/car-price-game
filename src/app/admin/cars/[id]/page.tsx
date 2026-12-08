import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAdminEmail } from "@/lib/supabase/auth";
import { strings } from "@/lib/strings";
import { getCarForEdit } from "@/server/admin/cars";
import { isUuid } from "@/server/admin/http";
import { photoUrl } from "@/server/game";
import CarEditor from "@/components/admin/CarEditor";

async function Loader({ params }: { params: Promise<{ id: string }> }) {
  await io(); // reads the signed-in session and live data
  // Dotted paths (e.g. the auth callback) skip the proxy, so every admin page checks the session itself.
  if (!(await getAdminEmail())) redirect("/admin/login");
  const { id } = await params;
  const db = createAdminClient();
  const car = isUuid(id) ? await getCarForEdit(db, id) : null;
  if (!car) return <p className="text-neutral-600">{strings.admin.notFound}</p>;
  const { updatedAt, ...rest } = car;
  void updatedAt;
  return <CarEditor car={{ ...rest, photos: car.photos.map((p) => ({ ...p, url: photoUrl(db, p.path) })) }} />;
}

export default function CarEditPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-4 px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{strings.admin.editTitle}</h1>
        <Link href="/admin" className="text-sm font-semibold text-emerald-700">{strings.admin.back}</Link>
      </header>
      <Suspense fallback={<p className="text-neutral-500">{strings.loading}</p>}>
        <Loader params={params} />
      </Suspense>
    </main>
  );
}
