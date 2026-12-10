"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { strings } from "@/lib/strings";

const a = strings.admin;

/** Makes the day's mosaic again now (it is also made automatically when the day's cars change). */
export function MosaicRebuild({ date }: { date: string }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  async function rebuild() {
    setState("busy");
    try {
      const res = await fetch("/api/admin/mosaic", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ date }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setState("idle");
      router.refresh();
    } catch {
      setState("failed");
    }
  }
  return (
    <div className="flex flex-col items-start gap-1">
      <button type="button" onClick={rebuild} disabled={state === "busy"}
        className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-semibold disabled:opacity-60">
        {state === "busy" ? a.mosaicRebuilding : a.mosaicRebuild}
      </button>
      {state === "failed" && <span className="text-sm text-red-700">{a.mosaicFailed}</span>}
    </div>
  );
}
