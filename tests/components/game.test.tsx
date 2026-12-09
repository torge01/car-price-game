import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, act } from "@testing-library/react";
import type { CarReveal, DayResults, PublicCar, TodayState } from "@/lib/types";
import { strings } from "@/lib/strings";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { EMPTY_SPECS } from "@/lib/specs";
import { Game } from "@/components/game/Game";

const specs = {
  ...EMPTY_SPECS,
  year: 2019, km: 98000, fuel: "Dizel", gearbox: "Otomatik", color: "Beyaz", bodyType: null,
  enginePower: null, drivetrain: null, paintedParts: [], changedParts: [], damageRecordTL: null, sellerType: null,
};
const car = (n: number): PublicCar => ({
  id: `car-${n}`, position: n, title: `Test Araba ${n}`, city: "İstanbul", district: null,
  listedOn: null, specs, description: "", photos: [],
});
const cars = [1, 2, 3].map(car);

const reveal = (n: number, price: number, guess: number, m: number): CarReveal => ({
  carId: `car-${n}`, price, guess, multiplier: m,
  histogram: { bins: new Array(20).fill(1), dots: null, youPos: 0.46, total: 40 },
  closerThanPct: 71,
});
const results: DayResults = {
  score: 1.31, betterThanPct: 78, players: 2418,
  histogram: { bins: new Array(16).fill(2), youPos: 0.15 },
  perCar: [
    { position: 1, title: "Test Araba 1", multiplier: 1.09 },
    { position: 2, title: "Test Araba 2", multiplier: 1.18 },
    { position: 3, title: "Test Araba 3", multiplier: 1.62 },
  ],
};
const live = (over: Partial<Extract<TodayState, { status: "live" }>> = {}): TodayState => ({
  status: "live", date: "2026-12-07", cars, reveals: [], results: null, ...over,
});

const respond = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body });

const guess = (value: string) => {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: strings.tahminEt }));
};

beforeEach(() => refresh.mockClear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("Game", () => {
  it("shows the coming-soon screen when the day is not live", () => {
    render(<Game initial={{ status: "not_live", date: "2026-12-07" }} />);
    expect(screen.getByText(strings.yakinda)).toBeTruthy();
  });

  it("starts at the first car without a reveal", () => {
    render(<Game initial={live({ reveals: [reveal(1, 850000, 800000, 1.06)] })} />);
    expect(screen.getByText("Test Araba 2")).toBeTruthy();
  });

  it("reveals after a guess, then moves to the next car", async () => {
    const fetchMock = respond(200, { reveal: reveal(1, 1650000, 1400000, 1.18), results: null });
    vi.stubGlobal("fetch", fetchMock);
    render(<Game initial={live()} />);
    expect(screen.getByText("Test Araba 1")).toBeTruthy();
    guess("1400000");
    await waitFor(() => expect(screen.getByText("1.650.000 TL")).toBeTruthy());
    expect(screen.getAllByText("×1,18").length).toBeGreaterThan(0);
    expect(screen.getByText(/%71/)).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/guess");
    expect(JSON.parse(init.body)).toEqual({ carId: "car-1", guess: 1400000 });

    fireEvent.click(screen.getByRole("button", { name: strings.sonrakiAraba }));
    expect(screen.getByText("Test Araba 2")).toBeTruthy();
  });

  it("hides the closer-than line when closerThanPct is null", async () => {
    const r = { ...reveal(1, 1650000, 1400000, 1.18), closerThanPct: null };
    vi.stubGlobal("fetch", respond(200, { reveal: r, results: null }));
    render(<Game initial={live()} />);
    guess("1400000");
    await waitFor(() => expect(screen.getByText("1.650.000 TL")).toBeTruthy());
    expect(screen.queryByText(new RegExp(strings.closerThan))).toBeNull();
  });

  it("shows 'Sonucu gör' after the last car and then the results", async () => {
    const all = [reveal(1, 1, 1, 1.09), reveal(2, 1, 1, 1.18)];
    const last = reveal(3, 2000000, 1000000, 2);
    vi.stubGlobal("fetch", respond(200, { reveal: last, results }));
    render(<Game initial={live({ reveals: all })} />);
    guess("1000000");
    await waitFor(() => expect(screen.getByText("2.000.000 TL")).toBeTruthy());
    expect(screen.queryByRole("button", { name: strings.sonrakiAraba })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: strings.seeResult }));
    expect(screen.getByRole("button", { name: strings.paylas })).toBeTruthy();
    expect(screen.getByText("×1,31")).toBeTruthy();
  });

  it("refreshes the router on 409 day_over", async () => {
    vi.stubGlobal("fetch", respond(409, { error: "day_over" }));
    render(<Game initial={live()} />);
    guess("1400000");
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it("refreshes the router on 404 (car pulled after the page loaded)", async () => {
    vi.stubGlobal("fetch", respond(404, { error: "not_found" }));
    render(<Game initial={live()} />);
    guess("1400000");
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(strings.errorSubmit)).toBeNull();
  });

  it("after a refresh that drops the pulled car, shows the results the server now sends", () => {
    const two = [reveal(1, 850000, 800000, 1.06), reveal(2, 900000, 800000, 1.12)];
    const { rerender } = render(<Game initial={live({ reveals: two })} />);
    expect(screen.getByText("Test Araba 3")).toBeTruthy();
    rerender(<Game initial={live({ cars: cars.slice(0, 2), reveals: two, results })} />);
    expect(screen.getByText("×1,31")).toBeTruthy();
  });

  it("shows an error and stays on the guess screen when the request fails", async () => {
    vi.stubGlobal("fetch", respond(500, { error: "x" }));
    render(<Game initial={live()} />);
    guess("1400000");
    await waitFor(() => expect(screen.getByText(strings.errorSubmit)).toBeTruthy());
    expect(screen.getByText("Test Araba 1")).toBeTruthy();
  });

  it("renders the results directly when results are set", () => {
    const all = [reveal(1, 1, 1, 1.09), reveal(2, 1, 1, 1.18), reveal(3, 1, 1, 1.62)];
    render(<Game initial={live({ reveals: all, results })} />);
    expect(screen.getByText("×1,31")).toBeTruthy();
    expect(screen.getByText(/%78/)).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.paylas })).toBeTruthy();
    expect(screen.getByText("×1,62")).toBeTruthy();
  });

  it("shows the better-than sentence without a number suffix", () => {
    const all = [reveal(1, 1, 1, 1.09), reveal(2, 1, 1, 1.18), reveal(3, 1, 1, 1.62)];
    render(<Game initial={live({ reveals: all, results })} />);
    expect(screen.getByText("Bugün 2.418 kişi oynadı · %78 oyuncudan daha iyisin")).toBeTruthy();
  });

  it("refreshes once when the countdown reaches zero", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-07T20:59:58Z")); // 23:59:58 in Istanbul
      const all = [reveal(1, 1, 1, 1.09), reveal(2, 1, 1, 1.18), reveal(3, 1, 1, 1.62)];
      render(<Game initial={live({ reveals: all, results })} />);
      expect(screen.getByText(/00:00:02/)).toBeTruthy();
      expect(refresh).not.toHaveBeenCalled();
      act(() => { vi.advanceTimersByTime(3000); });
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/00:00:00/)).toBeTruthy();
      act(() => { vi.advanceTimersByTime(10_000); });
      expect(refresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("hides the better-than line when betterThanPct is null", () => {
    const all = [reveal(1, 1, 1, 1.09), reveal(2, 1, 1, 1.18), reveal(3, 1, 1, 1.62)];
    render(<Game initial={live({ reveals: all, results: { ...results, betterThanPct: null } })} />);
    expect(screen.queryByText(/%78/)).toBeNull();
  });
});
