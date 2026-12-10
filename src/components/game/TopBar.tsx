import Link from "next/link";
import { strings } from "@/lib/strings";

// h-12 = 3rem, which must match --topbar-h in globals.css (ListingView sizes itself from it).
export function TopBar({ done, total, label }: { done: number; total: number; label: string | null }) {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900">
      <Link href="/" className="font-extrabold text-indigo-600">{strings.appName}</Link>
      {label && <span className="text-slate-500">{label}</span>}
      {total > 0 ? (
        <span className="flex gap-1" aria-hidden="true">
          {Array.from({ length: total }, (_, i) => (
            <span key={i} className={`h-2 w-2 rounded-full ${i < done ? "bg-indigo-600" : "bg-slate-200"}`} />
          ))}
        </span>
      ) : (
        <span />
      )}
    </header>
  );
}
