import { describe, it, expect } from "vitest";
import { guessAxisTicks, scoreAxisTicks } from "@/lib/axis";
import { formatShortTL } from "@/lib/format";

describe("formatShortTL", () => {
  it("shortens prices for chart labels", () => {
    expect(formatShortTL(845_000)).toBe("845 bin");
    expect(formatShortTL(1_690_000)).toBe("1,69 mn");
    expect(formatShortTL(2_000_000)).toBe("2 mn");
    expect(formatShortTL(563_333)).toBe("563 bin");
    expect(formatShortTL(999_999)).toBe("1 mn");
    expect(formatShortTL(16_900_000)).toBe("16,9 mn");
    expect(formatShortTL(0)).toBe("0");
  });
});

describe("axis ticks", () => {
  it("guess axis: half price, Cevap, double price, mirrored around the middle", () => {
    const t = guessAxisTicks(1_690_000);
    expect(t.map((x) => x.label)).toEqual(["845 bin", "Cevap", "3,38 mn"]);
    expect(t[1].pos).toBe(0.5);
    expect(t[0].pos).toBeGreaterThan(0.1);
    expect(t[0].pos + t[2].pos).toBeCloseTo(1);
  });
  it("score axis: ×1 at the left, ×3+ at the right", () => {
    const t = scoreAxisTicks();
    expect(t.map((x) => x.label)).toEqual(["×1", "×1,5", "×2", "×3+"]);
    expect(t[0].pos).toBe(0);
    expect(t[3].pos).toBe(1);
  });
});

import { guessOffset } from "@/components/game/results/AccuracyBar";

describe("guessOffset", () => {
  it("is 0 for an exact guess, negative when too low, positive when too high, capped at ±1", () => {
    expect(guessOffset(1_000_000, 1_000_000)).toBe(0);
    expect(guessOffset(500_000, 1_000_000)).toBeLessThan(0);
    expect(guessOffset(2_000_000, 1_000_000)).toBeGreaterThan(0);
    expect(guessOffset(2_000_000, 1_000_000)).toBeCloseTo(-guessOffset(500_000, 1_000_000));
    expect(guessOffset(10_000_000, 1_000_000)).toBe(1);
    expect(guessOffset(0, 1_000_000)).toBe(0);
  });
});
