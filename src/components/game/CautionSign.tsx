// The hard-mode caution sign (owner's request, Chat 13): a red-rimmed white triangle with a dark exclamation mark.
// Drawn here rather than taken from a stock picture. Decorative: the text next to it carries the meaning.

export function CautionSign({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 88" className={className} aria-hidden="true" data-caution>
      <path d="M50 6 L94 82 H6 Z" fill="#fff" stroke="#dc2626" strokeWidth="9" strokeLinejoin="round" />
      <path d="M45.5 33 h9 l-1.5 28 h-6 Z" fill="#0e0838" strokeLinejoin="round" stroke="#0e0838" strokeWidth="2" />
      <circle cx="50" cy="70" r="5" fill="#0e0838" />
    </svg>
  );
}

/** "Hard Mode" with the sign in front: the zor tag on the top bar and the results score card. */
export function HardModeTag({ label, small = false, className = "" }: { label: string; small?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 align-middle ${className}`}>
      <CautionSign className={small ? "size-4" : "size-5"} />
      <span className={`rounded bg-red-600 px-1.5 py-0.5 font-black text-white ${small ? "text-[10px]" : "text-xs"}`}>{label}</span>
    </span>
  );
}
