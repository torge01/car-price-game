import { Suspense } from "react";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { getAdminEmail } from "@/lib/supabase/auth";
import UploadForm from "@/components/admin/UploadForm";
import { strings } from "@/lib/strings";

async function Guarded() {
  await io(); // reads the signed-in session
  if (!(await getAdminEmail())) redirect("/admin/login");
  return <UploadForm />;
}

export default function NewCarPage() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-6 px-4 py-6">
      <h1 className="text-2xl font-bold">{strings.admin.newCarTitle}</h1>
      <Suspense fallback={<p className="text-neutral-500">{strings.loading}</p>}>
        <Guarded />
      </Suspense>
    </main>
  );
}
