import type { CSSProperties } from "react";
import Link from "next/link";
import { strings } from "@/lib/strings";
import { GateShifter } from "./guess/GateShifter";
import { HardModeTag } from "./CautionSign";

// Dark top bar from the owner's v0 design (branch v0/guess-screen-gearbox): title, "Araba N / 5" and a 5-speed gate
// shifter, one gear per car. The shifter's plate heats up in 4th and 5th gear, a slow-down sign blinks in 5th, and a
// thin rev bar along the top edge fills with each gear. After the last guess the engine cools down.
// h-16 = 4rem, which must match --topbar-h in globals.css (the screens below size themselves from it).

/** How hot the shifter's plate glows, per gear. */
const PLATE_HEAT = [0, 0, 0, 0.6, 1];
/** How far the rev bar is filled, per gear. */
const REV = [0.12, 0.4, 0.6, 0.8, 0.94];

type Props = {
  label: string | null;
  /** The current car's gear (1–5), or null for no shifter (results, coming soon). */
  gear: number | null;
  /** After the last guess: rev bar drops, plate cools, sign goes out. */
  cooling?: boolean;
  /** Hard-mode tag next to the label (e.g. "Hard Mode"), shown with the caution sign. */
  tag?: string;
  /** Small second line under the label (e.g. the date and race number of a past day). */
  note?: string;
};

export function TopBar({ label, gear, cooling = false, tag, note }: Props) {
  const g = gear === null ? null : Math.min(Math.max(gear, 1), 5);
  const split = strings.appName.lastIndexOf(strings.appNameAccent);
  return (
    // Without a shifter (results), the label sits on the right, as in v0's results header, so a long date line fits.
    <header className={`relative z-20 grid h-16 shrink-0 items-center gap-3 border-b border-hairline bg-night/85 px-4 text-white backdrop-blur-md ${
      g === null ? "grid-cols-[auto_1fr]" : "grid-cols-[1fr_auto_1fr]"}`}>
      {g !== null && (
        <div aria-hidden="true" data-rev data-cooling={cooling || undefined} style={{ "--rev": cooling ? 0.03 : REV[g - 1] } as CSSProperties}
          className="pointer-events-none absolute inset-x-0 top-0 h-1">
          <div className="engine-rev-strip absolute inset-x-0 top-0 h-[3px] overflow-hidden">
            <div className="engine-rev-cover absolute inset-0" />
          </div>
          <div className="engine-rev-redline absolute right-0 top-[3px] h-px w-[15%]" />
        </div>
      )}
      <Link href="/" className="text-base font-bold tracking-tight">
        {strings.appName.slice(0, split)}<span className="text-yellow-400">{strings.appName.slice(split)}</span>
      </Link>
      {/* With a tag, the tag sits above the label on phones (side by side from sm up), so the title keeps one line. */}
      <p className={`whitespace-nowrap text-sm font-bold tabular-nums text-indigo-200${g === null ? " text-right" : ""}${
        note ? " flex flex-col items-center gap-0.5 leading-tight" : tag ? " flex flex-col items-center gap-0.5 leading-tight sm:flex-row sm:gap-2" : ""}`} aria-live="polite">
        {tag && <HardModeTag label={tag} small />}
        {label}
        {note && <span className="text-[10px] font-semibold text-indigo-300">{note}</span>}
      </p>
      {g !== null && <div className="flex items-center justify-end gap-2">
        {g === 5 && !cooling && <SlowDownSign />}
        {g !== null && <GateShifter gear={g} heat={cooling ? 0 : PLATE_HEAT[g - 1]} height={56} className="block h-14 w-auto" />}
      </div>}
    </header>
  );
}

function SlowDownSign() {
  return (
    <svg viewBox="0 0 100 100" className="slow-sign size-10 shrink-0" role="img" aria-label="Yavaşla uyarısı">
      <rect x="15.5" y="15.5" width="69" height="69" rx="4" transform="rotate(45 50 50)" fill="#facc15" />
      <rect x="20" y="20" width="60" height="60" rx="2" transform="rotate(45 50 50)" fill="none" stroke="#0e0838" strokeWidth="3.5" />
      <g fill="#0e0838" fontFamily="Arial, Helvetica, sans-serif" fontWeight="900" textAnchor="middle">
        <text x="50" y="47" fontSize="17" letterSpacing="-0.5">SLOW</text>
        <text x="50" y="65" fontSize="17" letterSpacing="-0.5">DOWN</text>
      </g>
    </svg>
  );
}
