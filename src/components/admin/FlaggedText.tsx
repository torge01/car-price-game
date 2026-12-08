'use client';

import { useState } from "react";
import type { TextFlag } from "@/lib/textCheck";
import { strings } from "@/lib/strings";

const REASONS: Record<TextFlag["reason"], string> = {
  phone: strings.admin.flagPhone,
  amount: strings.admin.flagAmount,
  near_price: strings.admin.flagNearPrice,
  keyword: strings.admin.flagKeyword,
};

type Range = { start: number; end: number; reasons: TextFlag["reason"][] };

/** Overlapping flags (e.g. amount + near_price on one number) become one highlighted range. */
function merge(flags: TextFlag[]): Range[] {
  const out: Range[] = [];
  for (const f of [...flags].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && f.start < last.end) {
      last.end = Math.max(last.end, f.end);
      if (!last.reasons.includes(f.reason)) last.reasons.push(f.reason);
    } else out.push({ start: f.start, end: f.end, reasons: [f.reason] });
  }
  return out;
}

const label = (r: Range) => r.reasons.map((x) => REASONS[x]).join(", ");

/** Text with every flagged span highlighted yellow; the reason shows on hover (title) and on tap/focus. */
export function FlaggedText({ text, flags }: { text: string; flags: TextFlag[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const ranges = merge(flags);
  const parts: React.ReactNode[] = [];
  let at = 0;
  ranges.forEach((r, i) => {
    if (r.start > at) parts.push(text.slice(at, r.start));
    parts.push(
      <mark
        key={i}
        tabIndex={0}
        title={label(r)}
        data-reason={r.reasons.join(" ")}
        onClick={() => setOpen(open === i ? null : i)}
        onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(open === i ? null : i); } }}
        className="cursor-pointer rounded bg-yellow-200 px-0.5 text-neutral-900"
      >
        {text.slice(r.start, r.end)}
      </mark>,
    );
    at = r.end;
  });
  if (at < text.length) parts.push(text.slice(at));
  const openRange = open !== null ? ranges[open] : null;
  return (
    <div>
      <p className="whitespace-pre-wrap break-words text-sm">{parts}</p>
      {openRange && (
        <p role="status" className="mt-1 rounded bg-yellow-50 px-2 py-1 text-xs text-yellow-900">
          {label(openRange)}: “{text.slice(openRange.start, openRange.end)}”
        </p>
      )}
    </div>
  );
}
