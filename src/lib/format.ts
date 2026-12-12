import { strings } from "@/lib/strings";

export const MIN_GUESS = 1_000;
export const MAX_GUESS = 10_000_000_000;

const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

export function formatThousands(n: number): string {
  const r = Math.round(n);
  const sign = r < 0 ? "-" : "";
  return sign + String(Math.abs(r)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function formatTL(n: number): string {
  return `${formatThousands(n)} TL`;
}

export function formatMultiplier(m: number): string {
  return `×${m.toFixed(2).replace(".", ",")}`;
}

export function formatTurkishDate(isoDate: string): string {
  const [, m, d] = isoDate.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** "2026-12-12" -> "12.12.2026". */
export function formatDotDate(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}.${m}.${y}`;
}

/** The game's first live day; race #01. */
export const FIRST_RACE_DAY = "2026-12-10";

/** How many days the game has been live, as "#03" (at least two digits). Day-only dates, so time zones don't matter. */
export function raceNumber(isoDate: string): string {
  const days = Math.round((Date.parse(`${isoDate}T00:00:00Z`) - Date.parse(`${FIRST_RACE_DAY}T00:00:00Z`)) / 86_400_000);
  return `#${String(Math.max(1, days + 1)).padStart(2, "0")}`;
}

export type ParseResult =
  | { ok: true; value: number }
  | { ok: false; error: "empty" | "invalid" | "too_small" | "too_large" };

export function parseTLInput(raw: string): ParseResult {
  const s = raw.toLowerCase().replace(/₺|tl/g, "").replace(/\s+/g, "");
  if (s === "") return { ok: false, error: "empty" };
  const match = /^([\d.,]+)(milyon|bin|m|b)?$/.exec(s);
  if (!match) return { ok: false, error: "invalid" };
  const [, numPart, suffix] = match;
  let num: number;
  const millionSuffix = suffix === "milyon" || suffix === "m";
  if (!millionSuffix && /^\d{1,3}(\.\d{3})+$/.test(numPart)) {
    num = Number(numPart.replace(/\./g, ""));
  } else {
    const dec = numPart.replace(",", ".");
    if (!/^\d+(\.\d+)?$/.test(dec)) return { ok: false, error: "invalid" };
    num = Number(dec);
  }
  if (millionSuffix) num *= 1_000_000;
  else if (suffix === "bin" || suffix === "b") num *= 1_000;
  const value = Math.round(num);
  if (!Number.isFinite(value)) return { ok: false, error: "invalid" };
  if (value < MIN_GUESS) return { ok: false, error: "too_small" };
  if (value > MAX_GUESS) return { ok: false, error: "too_large" };
  return { ok: true, value };
}

const dots = (s: string) => s.split(".").length - 1;

/**
 * Live formatting for price inputs. Pure digits (or a grouped number such as "1.400.0") are re-grouped with
 * thousands dots; anything else ("1.4m", "1,5 milyon", "850 bin", a trailing ".") stays exactly as typed.
 *
 * `prev` is the box's text before this edit. When it was a grouped number ("3.131.515"), its dots were put
 * there by this function, so any edit that adds no new dot (deleting or inserting a digit anywhere) is
 * regrouped from its digits: "3.131.51" becomes "313.151".
 */
export function formatGuessInput(raw: string, prev = ""): string {
  const s = raw;
  if (s.trim() === "") return "";
  if (/^\d{1,3}(\.\d{3})+$/.test(prev) && /^[\d.]*\d$/.test(s) && dots(s) <= dots(prev)) {
    return formatThousands(Number(s.replace(/\./g, "")));
  }
  if (!/^\d[\d.]*$/.test(s) || s.endsWith(".") || s.includes("..")) return raw;
  const groups = s.split(".");
  // One dot: "1.4000" is an auto-grouped number plus a typed digit; "1.4" is a decimal.
  // Two or more dots: the user is typing groups by hand ("1.500.0" on the way to
  // "1.500.000"), so regroup only when the inner groups are whole and the last one is
  // whole or has one appended digit.
  const grouped =
    groups.length === 1 ||
    (groups.length === 2
      ? groups[1].length >= 3
      : groups.slice(1, -1).every((g) => g.length === 3) &&
        [3, 4].includes(groups[groups.length - 1].length));
  if (!grouped) return raw;
  return formatThousands(Number(s.replace(/\./g, "")));
}

/** How far a guess was from the price, and which way: "%9 az", "%21 fazla" or "tam isabet". */
export function formatMiss(guess: number, price: number, exact: string = strings.exactHit): string {
  const pct = Math.round((Math.abs(guess - price) / price) * 100);
  if (pct === 0) return exact;
  return (guess < price ? strings.missLow : strings.missHigh).replace("{n}", String(pct));
}

/** Short price for chart labels: 845000 -> "845 bin", 1690000 -> "1,69 mn", 2000000 -> "2 mn". */
export function formatShortTL(n: number): string {
  if (!(n > 0) || !Number.isFinite(n)) return "0";
  const r = Number(n.toPrecision(3));
  const fmt = (v: number) => v.toLocaleString("tr-TR", { maximumSignificantDigits: 3 });
  if (r >= 1e9) return `${fmt(r / 1e9)} mr`;
  if (r >= 1e6) return `${fmt(r / 1e6)} mn`;
  if (r >= 1e3) return `${fmt(r / 1e3)} bin`;
  return fmt(r);
}
