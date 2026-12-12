// The archive door's calendar sign (owner's request, Chat 13): a white desk calendar with two rings and a grid of days.
// Drawn here rather than taken from a stock picture. Decorative: the "Arşiv" text next to it carries the meaning.

export function CalendarSign({ className }: { className?: string }) {
  const days = [0, 1, 2, 3, 4].flatMap((c) => [0, 1, 2].map((r) => [24 + c * 12, 44 + r * 12]));
  return (
    <svg viewBox="0 0 100 92" className={className} aria-hidden="true" data-calendar>
      <rect x="8" y="14" width="84" height="72" rx="14" fill="#fff" stroke="#0e0838" strokeWidth="6" />
      <path d="M11 34 V28 a14 14 0 0 1 14-14 h50 a14 14 0 0 1 14 14 v6 Z" fill="#0e0838" />
      <rect x="27" y="4" width="10" height="22" rx="5" fill="#0e0838" stroke="#fff" strokeWidth="4" />
      <rect x="63" y="4" width="10" height="22" rx="5" fill="#0e0838" stroke="#fff" strokeWidth="4" />
      {days.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="8" height="8" rx="1.5" fill="#0e0838" />)}
    </svg>
  );
}
