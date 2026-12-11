import { formatDotDate, formatMultiplier, raceNumber } from "@/lib/format";
import { strings } from "@/lib/strings";
import type { DayResults } from "@/lib/types";

function square(m: number): string {
  if (m <= 1.15) return "🟩";
  if (m <= 1.5) return "🟨";
  if (m <= 2) return "🟧";
  return "🟥";
}

/** `date` is the ISO play date (YYYY-MM-DD). */
export function shareText(date: string, results: DayResults, siteUrl: string): string {
  const squares = [...results.perCar]
    .sort((a, b) => a.position - b.position)
    .map((c) => square(c.multiplier))
    .join("");
  return [
    `🚗 ${strings.appName} · ${formatDotDate(date)} · ${strings.race} ${raceNumber(date)}`,
    strings.shareScore.replace("{s}", formatMultiplier(results.score)),
    "",
    squares,
    "",
    strings.shareAsk,
    siteUrl,
  ].join("\n");
}
