'use client';

import { useState } from "react";
import type { DayResults } from "@/lib/types";
import { strings } from "@/lib/strings";
import { shareText } from "@/lib/share";
import type { Mode } from "@/lib/types";

const DEFAULT_CLASS =
  "flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-3 font-bold text-white hover:bg-indigo-700 active:bg-indigo-700 lg:text-lg";

export function ShareButton({ date, results, className = DEFAULT_CLASS, mode, past = false }: { date: string; results: DayResults; className?: string; mode?: Mode; past?: boolean }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const text = shareText(date, results, window.location.origin, mode, past);
    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // The player dismissed the share sheet or clipboard access was denied; nothing to do.
    }
  };

  return (
    <button
      type="button"
      onClick={share}
      className={className}
    >
      <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round"
        strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3v13M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
      </svg>
      {copied ? strings.copied : strings.paylas}
    </button>
  );
}
