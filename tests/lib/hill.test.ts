import { describe, it, expect } from "vitest";
import { smoothBins, sigmaFor, hillPath, closerBand } from "@/lib/hill";

describe("hill", () => {
  it("smoothBins peaks at 1, keeps length, has no edge dip", () => {
    const s = smoothBins([0, 0, 10, 0, 0]);
    expect(s).toHaveLength(5);
    expect(Math.max(...s)).toBe(1);
    expect(s[2]).toBe(1);
    expect(s[0]).toBeCloseTo(s[4]);
    expect(smoothBins([5, 5, 5, 5, 5]).every((v) => Math.abs(v - 1) < 1e-9)).toBe(true);
  });
  it("smoothBins of nothing is flat zero", () => {
    expect(smoothBins([0, 0, 0])).toEqual([0, 0, 0]);
    expect(smoothBins([])).toEqual([]);
  });
  it("hillPath starts and ends on the base line", () => {
    const d = hillPath([0, 1], 100, 90, 60);
    expect(d.startsWith("M0,90")).toBe(true);
    expect(d).toContain("L75,30");
    expect(d.endsWith("L100,90 Z")).toBe(true);
  });
  it("closerBand mirrors around the answer", () => {
    expect(closerBand(0.4)).toEqual([0.4, 0.6]);
    expect(closerBand(0.7)[0]).toBeCloseTo(0.3);
    expect(closerBand(0.5)).toEqual([0.5, 0.5]);
  });
  it("few guesses are smoothed wider, so one guess is a soft bell, not a spike", () => {
    expect(sigmaFor(1)).toBe(6);
    expect(sigmaFor(4)).toBe(3);
    expect(sigmaFor(16)).toBe(1.5);
    expect(sigmaFor(500)).toBe(1.5);
    const one = new Array(40).fill(0);
    one[20] = 1;
    const bell = smoothBins(one, sigmaFor(1));
    expect(bell[20]).toBe(1);
    expect(bell[14]).toBeGreaterThan(0.5);
    expect(bell[0]).toBeLessThan(0.01);
  });
});
