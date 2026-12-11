import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { RevealView, closeness } from "@/components/game/RevealView";
import { zoomHalf } from "@/components/game/reveal/PriceHill";
import { reveal } from "../helpers/gameFixtures";

beforeEach(() => {
  // Reduced motion: count-ups land on their final value at once.
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce"), media: q }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("answer screen", () => {
  it("signal bars: within 5% → 3, within 25% → 2, further → 1", () => {
    expect(closeness(1)).toBe(3);
    expect(closeness(1.05)).toBe(3);
    expect(closeness(1.2)).toBe(2);
    expect(closeness(1.25)).toBe(2);
    expect(closeness(1.6)).toBe(1);
  });

  it("zooms to half…double, widening only to keep the guess in view", () => {
    const min = zoomHalf(0.5);
    expect(zoomHalf(0.45)).toBe(min);
    expect(3 ** (2 * min)).toBeCloseTo(2);
    expect(zoomHalf(0.1)).toBeCloseTo(0.4);
    expect(zoomHalf(0)).toBe(0.5);
    expect(zoomHalf(1)).toBe(0.5);
  });

  it("shows the real price, the axis ends at half and double, and how many were closer", async () => {
    render(<RevealView reveal={{ ...reveal(1, 1_250_000, 1_000_000, 1.25), rank: 8, histogram: { bins: new Array(40).fill(1), dots: null, youPos: 0.4, total: 31 } }} isLast={false} onNext={() => {}} />);
    expect(screen.getByText("1.250.000 TL")).toBeTruthy();
    expect(screen.getByText("625 bin")).toBeTruthy();
    expect(screen.getByText("2,5 mn")).toBeTruthy();
    expect(await screen.findByText("7 kişi seni solladı!")).toBeTruthy();
    expect(screen.getByText("Seni gölgede bırakanlar⛐🥶")).toBeTruthy();
    expect(screen.getByText("Sen · 1 mn")).toBeTruthy();
    expect(document.querySelectorAll(".signal.opacity-20")).toHaveLength(1);
  });

  it("nobody closer and a spot-on guess: says so in the owner's words", async () => {
    render(<RevealView reveal={{ ...reveal(1, 1_000_000, 1_000_000, 1), rank: 1 }} isLast onNext={() => {}} />);
    expect(await screen.findByText("Zirve tektir...")).toBeTruthy();
    expect(screen.getByText(/İlanı sen mi verdin yoksa\?/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Piyasa Bilgini Gör" })).toBeTruthy();
  });
});
