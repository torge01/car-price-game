'use client';

import { useState } from "react";
import type { DayResults } from "@/lib/types";
import { strings } from "@/lib/strings";
import { shareText } from "@/lib/share";

export function ShareButton({ date, results }: { date: string; results: DayResults }) {
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const text = shareText(date, results, window.location.origin);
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
      className="w-full rounded-xl bg-indigo-600 py-3 font-bold text-white hover:bg-indigo-700 active:bg-indigo-700 lg:text-lg"
    >
      {copied ? strings.copied : strings.paylas}
    </button>
  );
}
