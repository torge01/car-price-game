const ISTANBUL_OFFSET_MS = 3 * 3_600_000; // Turkey is UTC+3 year-round (no DST)

export function istanbulDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function msUntilNextIstanbulMidnight(now: Date = new Date()): number {
  const [y, m, d] = istanbulDate(now).split("-").map(Number);
  const nextMidnightUtc = Date.UTC(y, m - 1, d + 1) - ISTANBUL_OFFSET_MS;
  return nextMidnightUtc - now.getTime();
}

/** Adds whole days to a 'YYYY-MM-DD' string (plain calendar arithmetic, no time zones involved). */
export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** `YYYY-MM-DD` that is a real calendar date (round-trips through Date). */
export function isCalendarDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
