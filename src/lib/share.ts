import { formatDotDate, formatMultiplier, raceNumber } from "@/lib/format";
import { strings } from "@/lib/strings";
import type { DayResults, Mode } from "@/lib/types";

function square(m: number): string {
  if (m <= 1.15) return "🟩";
  if (m <= 1.5) return "🟨";
  if (m <= 2) return "🟧";
  return "🟥";
}

/** `date` is the ISO play date (YYYY-MM-DD). Zor shares name the mode after the app name. */
export function shareText(date: string, results: DayResults, siteUrl: string, mode: Mode = "regular", past = false): string {
  const squares = [...results.perCar]
    .sort((a, b) => a.position - b.position)
    .map((c) => square(c.multiplier))
    .join("");
  return [
    `🚗 ${strings.appName}${mode === "zor" ? ` ${strings.zorShareTag}` : ""} · ${formatDotDate(date)} · ${strings.race} ${raceNumber(date)}${past ? ` · ${strings.archiveShareTag}` : ""}`,
    strings.shareScore.replace("{s}", formatMultiplier(results.score)),
    "",
    squares,
    "",
    strings.shareAsk,
    siteUrl,
  ].join("\n");
}
