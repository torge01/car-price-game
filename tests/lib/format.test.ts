import { describe, it, expect } from 'vitest';
import {
  formatThousands, formatTL, formatMultiplier, formatTurkishDate, formatDotDate, raceNumber,
  parseTLInput, formatMiss, MIN_GUESS, MAX_GUESS,
} from '@/lib/format';

describe('formatting', () => {
  it('formats thousands, TL, multiplier', () => {
    expect(formatThousands(1650000)).toBe('1.650.000');
    expect(formatThousands(999)).toBe('999');
    expect(formatTL(1650000)).toBe('1.650.000 TL');
    expect(formatMultiplier(1.18)).toBe('×1,18');
    expect(formatMultiplier(1)).toBe('×1,00');
  });
  it('formats Turkish date', () => {
    expect(formatTurkishDate('2026-12-07')).toBe('7 Aralık');
    expect(formatTurkishDate('2026-01-31')).toBe('31 Ocak');
  });
  it('dates as dd.mm.yyyy', () => {
    expect(formatDotDate('2026-12-12')).toBe('12.12.2026');
    expect(formatDotDate('2027-01-05')).toBe('05.01.2027');
  });
  it('race number: days since the first live day (10 December 2026), two digits', () => {
    expect(raceNumber('2026-12-10')).toBe('#01');
    expect(raceNumber('2026-12-12')).toBe('#03');
    expect(raceNumber('2027-01-09')).toBe('#31');
    expect(raceNumber('2027-12-10')).toBe('#366');
    expect(raceNumber('2026-12-01')).toBe('#01');
  });
  it('exposes limits', () => {
    expect(MIN_GUESS).toBe(1_000);
    expect(MAX_GUESS).toBe(10_000_000_000);
  });
});

describe('parseTLInput', () => {
  const ok = (s: string, v: number) => expect(parseTLInput(s)).toEqual({ ok: true, value: v });
  const err = (s: string, e: string) => expect(parseTLInput(s)).toEqual({ ok: false, error: e });
  it('parses plain and separated numbers', () => {
    ok('1.400.000', 1400000); ok('1400000', 1400000); ok('1400000 TL', 1400000);
    ok('1 400 000', 1400000); ok('₺1.400.000', 1400000);
  });
  it('parses suffixes', () => {
    ok('1,4 milyon', 1400000); ok('1.4m', 1400000); ok('1,4M', 1400000);
    ok('850 bin', 850000); ok('850b', 850000);
  });
  it('treats . and , as decimal with million suffix', () => {
    ok('1.250m', 1250000); ok('1.375 milyon', 1375000);
    ok('2.500 milyon', 2500000); ok('1,25 milyon', 1250000);
  });
  it('keeps dot-thousands with bin suffix', () => {
    ok('1.500 bin', 1500000); ok('850 bin', 850000);
    ok('1,5 bin', 1500); err('0,5 bin', 'too_small');
  });
  it('rejects bad input', () => {
    err('', 'empty'); err('   ', 'empty'); err('TL', 'empty');
    err('abc', 'invalid'); err('-5', 'invalid'); err('99 milyar', 'invalid');
    err('1,2,3', 'invalid');
  });
  it('range checks', () => {
    err('500', 'too_small'); err('0', 'too_small');
    ok('1000', 1000);
    ok('10000000000', 10_000_000_000);
    err('10000000001', 'too_large');
    err('99999999 milyon', 'too_large');
  });
});

import { formatGuessInput } from "@/lib/format";

describe("formatGuessInput", () => {
  it("groups pure digits and regroups grouped numbers", () => {
    expect(formatGuessInput("1400000")).toBe("1.400.000");
    expect(formatGuessInput("1.4000")).toBe("14.000");
    expect(formatGuessInput("1.400.000")).toBe("1.400.000");
    expect(formatGuessInput("1.400.0000")).toBe("14.000.000");
    expect(formatGuessInput("")).toBe("");
  });
  it("leaves decimals, suffixes, spaces, commas and trailing dots as typed", () => {
    for (const s of ["1.", "1.4", "1.40", "1.4m", "1,5", "1,5 milyon", "850 bin", "850 ", "1.4 m", "1..4"]) {
      expect(formatGuessInput(s)).toBe(s);
    }
  });
  it("keeps a hand-typed dotted number intact while it is being typed", () => {
    for (const s of ["1.400.0", "1.400.00", "1.500.", "12.5.0"]) {
      expect(formatGuessInput(s)).toBe(s);
    }
    let v = "";
    for (const ch of "1.500.000") v = formatGuessInput(v + ch);
    expect(v).toBe("1.500.000");
  });
  it("regroups after deleting the last digit, at every length", () => {
    let v = "3.131.515";
    const seen: string[] = [];
    while (v !== "") {
      v = formatGuessInput(v.slice(0, -1), v);
      seen.push(v);
    }
    expect(seen).toEqual(["313.151", "31.315", "3.131", "313", "31", "3", ""]);
  });
  it("regroups after typing digits one by one, at every length", () => {
    let v = "";
    const seen: string[] = [];
    for (const ch of "3131515") {
      v = formatGuessInput(v + ch, v);
      seen.push(v);
    }
    expect(seen).toEqual(["3", "31", "313", "3.131", "31.315", "313.151", "3.131.515"]);
  });
  it("regroups after deleting or adding a digit in the middle", () => {
    expect(formatGuessInput("3.31.515", "3.131.515")).toBe("331.515");
    expect(formatGuessInput("1.00", "1.000")).toBe("100");
    expect(formatGuessInput("3.9131.515", "3.131.515")).toBe("39.131.515");
    expect(formatGuessInput("3131.515", "3.131.515")).toBe("3.131.515");
  });
  it("still keeps a dot the player types after a grouped number", () => {
    expect(formatGuessInput("1.400.", "1.400")).toBe("1.400.");
    expect(formatGuessInput("1.4", "1.")).toBe("1.4");
    expect(formatGuessInput("1.4m", "1.4")).toBe("1.4m");
  });
});

describe('formatMiss', () => {
  it('says how far off and which way', () => {
    expect(formatMiss(620_000, 685_000)).toBe('%9 az');
    expect(formatMiss(829_000, 685_000)).toBe('%21 fazla');
  });
  it('rounds and calls a near-exact guess tam isabet', () => {
    expect(formatMiss(685_000, 685_000)).toBe('tam isabet');
    expect(formatMiss(685_400, 685_000)).toBe('tam isabet');
    expect(formatMiss(2_055_000, 685_000)).toBe('%200 fazla');
  });
});
