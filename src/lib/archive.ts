import { addDays, isCalendarDate, istanbulDate } from '@/lib/day';

/** How many past days the archive reaches back. */
export const ARCHIVE_DAYS = 30;

/** The playable past dates (Istanbul): from today minus 30 up to yesterday, both included. */
export function archiveWindow(now: Date): { from: string; to: string } {
  const today = istanbulDate(now);
  return { from: addDays(today, -ARCHIVE_DAYS), to: addDays(today, -1) };
}

export function inArchive(date: string, now: Date): boolean {
  const { from, to } = archiveWindow(now);
  return isCalendarDate(date) && from <= date && date <= to;
}
