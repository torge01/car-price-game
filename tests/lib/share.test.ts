import { describe, it, expect } from "vitest";
import { shareText } from "@/lib/share";
import { raceNumber } from "@/lib/format";
import type { DayResults } from "@/lib/types";

const results = (ms: number[], score: number): DayResults => ({
  score,
  rank: 22,
  players: 100,
  histogram: { bins: [], youPos: 0.2 },
  perCar: ms.map((multiplier, i) => ({ position: i + 1, title: `Araba ${i + 1}`, multiplier, guess: 1, price: 1 })),
});

describe("shareText", () => {
  it("builds the share text in the owner's wording", () => {
    const text = shareText("2026-12-07", results([1.09, 1.18, 1.62, 1.25, 2.4], 1.41), "https://example.com");
    expect(text).toBe("🚗 ¿Kaça Gider? · 07.12.2026 · Yarış #01\nSkorum: ×1,41\n\n🟩🟨🟧🟨🟥\n\nSen kaç yapacaksın?\nhttps://example.com");
  });
  it("uses the thresholds 1.15 / 1.5 / 2 inclusively", () => {
    const text = shareText("2026-12-07", results([1.15, 1.5, 2, 2.01, 1], 1.5), "https://x.y");
    expect(text.split("\n")[3]).toBe("🟩🟨🟧🟥🟩");
  });
  it("orders squares by position", () => {
    const r = results([2.4, 1.0], 1.5);
    r.perCar = [r.perCar[0], r.perCar[1]].reverse();
    expect(shareText("2026-12-07", r, "u").split("\n")[3]).toBe("🟥🟩");
  });
  it("zor share text names the mode", () => {
    const text = shareText("2026-12-07", results([1.09, 1.18, 1.62, 1.25, 2.4], 1.41), "https://example.com", "zor");
    const lines = text.split("\n");
    expect(lines[0]).toBe(`🚗 ¿Kaça Gider? Zor · 07.12.2026 · Yarış ${raceNumber("2026-12-07")}`);
    expect(lines.slice(1)).toEqual(["Skorum: ×1,41", "", "🟩🟨🟧🟨🟥", "", "Sen kaç yapacaksın?", "https://example.com"]);
  });
  it("past day share text ends the first line with the archive tag", () => {
    const r = results([1.09, 1.18, 1.62, 1.25, 2.4], 1.41);
    expect(raceNumber("2026-12-10")).toBe("#01");
    expect(shareText("2026-12-10", r, "https://x.y", "regular", true).split("\n")[0]).toBe("🚗 ¿Kaça Gider? · 10.12.2026 · Yarış #01 · Geçmiş gün");
    expect(shareText("2026-12-10", r, "https://x.y", "zor", true).split("\n")[0]).toBe("🚗 ¿Kaça Gider? Zor · 10.12.2026 · Yarış #01 · Geçmiş gün");
  });
  it("an on-day result opened from the archive has no archive tag", () => {
    const r = results([1.09, 1.18, 1.62, 1.25, 2.4], 1.41);
    expect(shareText("2026-12-10", r, "https://x.y", "regular", false).split("\n")[0]).toBe("🚗 ¿Kaça Gider? · 10.12.2026 · Yarış #01");
  });
});
