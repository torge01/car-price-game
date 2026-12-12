import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { RevealView } from "@/components/game/RevealView";
import { multiplierToT } from "@/components/game/reveal/MiniSpeedometer";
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
  it("mini speedometer: ×1 far left, ×2 straight up, ×3 and worse far right", () => {
    expect(multiplierToT(1)).toBe(0);
    expect(multiplierToT(2)).toBe(0.5);
    expect(multiplierToT(3)).toBe(1);
    expect(multiplierToT(7)).toBe(1);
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
    expect(screen.getByText("%20 az")).toBeTruthy();
    expect(document.querySelector(".answer-needle")).toBeTruthy();
  });

  it("too low: the price sits above your guess; too high: below it", () => {
    const order = () => screen.getAllByText(/^(İlan fiyatı|Senin tahminin)$/).map((e) => e.textContent);
    render(<RevealView reveal={reveal(1, 1_000_000, 800_000, 1.25)} isLast={false} onNext={() => {}} />);
    expect(order()).toEqual(["İlan fiyatı", "Senin tahminin"]);
    cleanup();
    render(<RevealView reveal={reveal(1, 1_000_000, 1_300_000, 1.3)} isLast={false} onNext={() => {}} />);
    expect(order()).toEqual(["Senin tahminin", "İlan fiyatı"]);
  });

  it("nobody closer and a spot-on guess: says so in the owner's words", async () => {
    render(<RevealView reveal={{ ...reveal(1, 1_000_000, 1_000_000, 1), rank: 1 }} isLast onNext={() => {}} />);
    expect(await screen.findByText("Zirve tektir...")).toBeTruthy();
    expect(screen.getByText(/İlanı sen mi verdin yoksa\?/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Piyasa Bilgini Gör" })).toBeTruthy();
    expect(document.querySelectorAll(".answer-spark")).toHaveLength(10);
  });

  it("shows the car title at the top only when given", () => {
    render(<RevealView reveal={reveal(1, 1_000_000, 800_000, 1.25)} isLast={false} onNext={() => {}} title="Zor Araç 1" />);
    expect(screen.getByText("Zor Araç 1")).toBeTruthy();
    cleanup();
    render(<RevealView reveal={reveal(1, 1_000_000, 800_000, 1.25)} isLast={false} onNext={() => {}} />);
    expect(screen.queryByText("Test Araba 1")).toBeNull();
  });
});
