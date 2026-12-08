import { describe, expect, it } from "vitest";
import { betterThanPct, dailyScore, multiplier } from "@/lib/scoring";

describe("multiplier", () => {
  it("is symmetric and >= 1", () => {
    expect(multiplier(200, 100)).toBe(2);
    expect(multiplier(50, 100)).toBe(2);
    expect(multiplier(100, 100)).toBe(1);
  });
  it("rejects non-positive input", () => {
    expect(() => multiplier(0, 100)).toThrow();
    expect(() => multiplier(100, 0)).toThrow();
    expect(() => multiplier(-5, 100)).toThrow();
  });
});

describe("dailyScore", () => {
  it("is the geometric mean", () => {
    expect(dailyScore([1, 4])).toBeCloseTo(2);
    expect(dailyScore([1.18, 1.18, 1.18])).toBeCloseTo(1.18);
  });
  it("rejects an empty day", () => {
    expect(() => dailyScore([])).toThrow();
  });
});

describe("betterThanPct", () => {
  it("is the rounded share of others strictly worse", () => {
    expect(betterThanPct(1.2, [1.1, 1.5, 2, 3])).toBe(75);
    expect(betterThanPct(1.2, [1.2])).toBe(0);
    expect(betterThanPct(1.2, [1.1, 1.5, 2])).toBe(67);
  });
  it("is null with no other players", () => {
    expect(betterThanPct(1.2, [])).toBeNull();
  });
});
