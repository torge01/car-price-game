import { describe, it, expect } from "vitest";
import { shareText } from "@/lib/share";
import type { DayResults } from "@/lib/types";

const results = (ms: number[], score: number): DayResults => ({
  score,
  rank: 22,
  players: 100,
  histogram: { bins: [], youPos: 0.2 },
  perCar: ms.map((multiplier, i) => ({ position: i + 1, title: `Araba ${i + 1}`, multiplier, guess: 1, price: 1 })),
});

describe("shareText", () => {
  it("builds the four-line share text with a key", () => {
    const text = shareText("2026-12-07", results([1.09, 1.18, 1.62, 1.25, 2.4], 1.41), "https://example.com");
    expect(text).toBe(
      "Arabayı Fiyatla · 7 Aralık · ×1,41\n🟩🟨🟧🟨🟥\n🟩 %15'e kadar · 🟨 %50'ye kadar · 🟧 2 kata kadar · 🟥 daha fazla\nhttps://example.com",
    );
  });
  it("uses the thresholds 1.15 / 1.5 / 2 inclusively", () => {
    const text = shareText("2026-12-07", results([1.15, 1.5, 2, 2.01, 1], 1.5), "https://x.y");
    expect(text.split("\n")[1]).toBe("🟩🟨🟧🟥🟩");
  });
  it("orders squares by position", () => {
    const r = results([2.4, 1.0], 1.5);
    r.perCar = [r.perCar[0], r.perCar[1]].reverse();
    expect(shareText("2026-12-07", r, "u").split("\n")[1]).toBe("🟥🟩");
  });
});
