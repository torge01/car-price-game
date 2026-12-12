import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, act } from "@testing-library/react";
import { strings } from "@/lib/strings";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
vi.mock("next/link", () => ({ default: ({ href, children, ...p }: any) => <a href={href} {...p}>{children}</a> }));

import { Game } from "@/components/game/Game";
import { cars, reveal, results, live } from "../helpers/gameFixtures";

const respond = (status: number, body: unknown) =>
  vi.fn().mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body });

const guess = (value: string) => {
  fireEvent.change(screen.getByRole("textbox"), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: strings.tahminEt }));
};

beforeEach(() => refresh.mockClear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

// The caption text is also the svg's title/aria-label, so look at the visible <p> only.
const captions = (t: string) => screen.queryAllByText(t).filter((e) => e.tagName === 'P' || e.tagName === 'FIGCAPTION');

describe("Game", () => {
  it("shows the coming-soon screen when the day is not live", () => {
    render(<Game initial={{ status: "not_live", date: "2026-12-07", mode: "regular" }} />);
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
    expect(screen.getByText(/40 kişiden/)).toBeTruthy();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/guess");
    expect(JSON.parse(init.body)).toEqual({ carId: "car-1", guess: 1400000 });

    fireEvent.click(screen.getByRole("button", { name: strings.sonrakiAraba }));
    expect(screen.getByText("Test Araba 2")).toBeTruthy();
  });

  it("hides the rank line when rank is null", async () => {
    const r = { ...reveal(1, 1650000, 1400000, 1.18), rank: null };
    vi.stubGlobal("fetch", respond(200, { reveal: r, results: null }));
    render(<Game initial={live()} />);
    guess("1400000");
    await waitFor(() => expect(screen.getByText("1.650.000 TL")).toBeTruthy());
    expect(screen.queryByText(/kişiden/)).toBeNull();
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
    expect(screen.getByText(/2\.418 kişiden/)).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.paylas })).toBeTruthy();
    expect(screen.getByText("×1,62")).toBeTruthy();
  });

  it("refreshes once when the countdown reaches zero", () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-07T20:59:58Z")); // 23:59:58 in Istanbul
      const all = [reveal(1, 1, 1, 1.09), reveal(2, 1, 1, 1.18), reveal(3, 1, 1, 1.62)];
      render(<Game initial={live({ reveals: all, results })} />);
      expect(screen.getByRole("timer", { name: "00:00:02" })).toBeTruthy();
      expect(refresh).not.toHaveBeenCalled();
      act(() => { vi.advanceTimersByTime(3000); });
      expect(refresh).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("timer", { name: "00:00:00" })).toBeTruthy();
      act(() => { vi.advanceTimersByTime(10_000); });
      expect(refresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("hides the rank line when rank is null", () => {
    const all = [reveal(1, 1, 1, 1.09), reveal(2, 1, 1, 1.18), reveal(3, 1, 1, 1.62)];
    render(<Game initial={live({ reveals: all, results: { ...results, rank: null } })} />);
    expect(screen.queryByText(/kişiden/)).toBeNull();
  });

  it('shows the miss, the hill and the rank after a guess', async () => {
    vi.stubGlobal('fetch', respond(200, { reveal: reveal(1, 850000, 800000, 1.06), results: null }));
    render(<Game initial={live()} />);
    guess('800000');
    await screen.findByText(strings.priceLabel);
    expect(screen.getByText(/%6 az/)).toBeTruthy();
    expect(screen.getByText(/40 kişiden/)).toBeTruthy();
    expect(document.querySelector('path.hill')).toBeTruthy();
  });
  it('only player: the curve still shows, but no rank', async () => {
    const one = new Array(40).fill(0); one[18] = 1;
    const solo = { ...reveal(1, 850000, 800000, 1.06), rank: null, histogram: { bins: one, dots: [0.47], youPos: 0.47, total: 1 } };
    vi.stubGlobal('fetch', respond(200, { reveal: solo, results: null }));
    render(<Game initial={live()} />);
    guess('800000');
    await screen.findByText(strings.priceLabel);
    expect(document.querySelector('path.hill')).toBeTruthy();
    expect(screen.queryByText(/kişiden/)).toBeNull();
    expect(screen.getByText(/%6 az/)).toBeTruthy();
  });
  it('quiet car: three guesses still make a curve, with dots and the band', async () => {
    const three = new Array(40).fill(0); three[12] = 1; three[18] = 1; three[24] = 1;
    const quiet = { ...reveal(1, 850000, 800000, 1.06), histogram: { bins: three, dots: [0.3, 0.47, 0.6], youPos: 0.47, total: 3 } };
    vi.stubGlobal('fetch', respond(200, { reveal: quiet, results: null }));
    render(<Game initial={live()} />);
    guess('800000');
    await screen.findByText(strings.priceLabel);
    expect(document.querySelector('path.hill')).toBeTruthy();
    expect(document.querySelectorAll('.dot')).toHaveLength(3);
    expect(document.querySelector('.band')).toBeTruthy();
    expect(captions(strings.bandCaptionCar)).toHaveLength(1);
  });
  it('quiet car, zero-width band: no band and no caption', async () => {
    const best = { ...reveal(1, 850000, 800000, 1.06), histogram: { bins: new Array(40).fill(0), dots: [0.5, 0.3, 0.6], youPos: 0.5, total: 3 } };
    vi.stubGlobal('fetch', respond(200, { reveal: best, results: null }));
    render(<Game initial={live()} />);
    guess('800000');
    await screen.findByText(strings.priceLabel);
    expect(captions(strings.bandCaptionCar)).toHaveLength(0);
  });
  it('results, quiet day: five players still make a curve, with your pin and the caption', () => {
    const five = new Array(30).fill(0); [2, 5, 9, 9, 14].forEach((b) => five[b]++);
    const quiet = { ...results, players: 5, histogram: { bins: five, youPos: 0.3 } };
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results: quiet })} />);
    expect(document.querySelector('path.hill')).toBeTruthy();
    expect(document.querySelector('.you')).toBeTruthy();
    expect(captions(strings.bandCaptionDay)).toHaveLength(1);
  });
  it('results, best score: no caption', () => {
    const best = { ...results, players: 5, histogram: { ...results.histogram, bins: new Array(40).fill(0), youPos: 0 } };
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results: best })} />);
    expect(captions(strings.bandCaptionDay)).toHaveLength(0);
  });
  it('results, a full day: hill, shaded band and its caption', () => {
    const busy = { ...results, players: 40, histogram: { bins: [0, 3, 8, 12, 6, 2, 1, 0, 0, 0], youPos: 0.4 } };
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results: busy })} />);
    expect(document.querySelector('path.hill')).toBeTruthy();
    expect(document.querySelector('path.band')).toBeTruthy();
    expect(captions(strings.bandCaptionDay)).toHaveLength(1);
    expect(screen.getByRole('img', { name: /40 oyuncunun skor dağılımı/ })).toBeTruthy();
  });
  it('results: one line per car (no accuracy bars), the best car picked out in yellow', () => {
    const r = { ...results, perCar: [
      { position: 1, title: 'A', multiplier: 1.5, guess: 1_500_000, price: 1_000_000 },
      { position: 2, title: 'B', multiplier: 1.1, guess: 900_000, price: 990_000 },
    ] };
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results: r })} />);
    expect(document.querySelectorAll('.accuracy-bar')).toHaveLength(0);
    const rows = screen.getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    // one line: title, miss and chip are siblings in the row, not stacked in a column
    expect(rows[0].querySelector('.flex-col')).toBeNull();
    expect(rows[0].textContent).toContain('%50 fazla');
    expect(rows[1].textContent).toContain(strings.bestTag);
    expect(screen.getByText('×1,10').className).toMatch(/yellow/);
    expect(screen.getByText('×1,50').className).not.toMatch(/yellow/);
  });
  it('results: rank, per-car misses, Ana sayfa link home', () => {
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results })} />);
    expect(screen.getByText(/2418 kişiden|2\.418 kişiden/)).toBeTruthy();
    expect(screen.getAllByText(/%6 az/).length).toBe(3);
    expect(screen.getByRole('link', { name: strings.anaSayfa }).getAttribute('href')).toBe('/');
  });
  it('results: the banter stamp, "Motor Boğuldu!" outside the top 10%', () => {
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results })} />);
    expect(screen.getByRole('heading', { name: strings.banterLow })).toBeTruthy();
  });
  it('results: the banter stamp for the top 10%', () => {
    const top = { ...results, rank: 3, players: 40 };
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results: top })} />);
    expect(screen.getByRole('heading', { name: strings.banterTop })).toBeTruthy();
  });
  it('results: the only player of the day is first, so gets the top stamp', () => {
    const solo = { ...results, rank: null, players: 1 };
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results: solo })} />);
    expect(screen.getByRole('heading', { name: strings.banterTop })).toBeTruthy();
  });
  it('results: the score chart "Bugün herkese göre" starts right after the score card reveals', () => {
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results })} />);
    const chart = screen.getByRole('region', { name: strings.scoreChartLabel });
    expect(chart.querySelector('path.hill')).toBeTruthy();
    expect(chart.querySelector('.chart-wipe')).toBeTruthy();
    expect(chart.style.getPropertyValue('--chart-delay')).toBe('250ms');
  });
  it('results: the best car gets the "En iyi" tag', () => {
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results })} />);
    const best = screen.getByText('×1,09').closest('li')!;
    expect(best.textContent).toContain(strings.bestTag);
    expect(screen.getAllByText(strings.bestTag)).toHaveLength(1);
  });
  it('results, only player: the curve still shows, but no rank', () => {
    const one = new Array(30).fill(0); one[7] = 1;
    const solo = { ...results, rank: null, players: 1, histogram: { bins: one, youPos: 0.25 } };
    render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results: solo })} />);
    expect(document.querySelector('path.hill')).toBeTruthy();
    expect(screen.queryByText(/kişiden/)).toBeNull();
  });
  it('results: the top bar shows the date as dd.mm.yyyy and the race number', () => {
    render(<Game initial={live({ date: '2026-12-12', reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results })} />);
    expect(screen.getByText('12.12.2026 · Yarış #03')).toBeTruthy();
  });
  it('the game name in the top bar links home', () => {
    render(<Game initial={live()} />);
    expect(screen.getByRole('link', { name: strings.appName }).getAttribute('href')).toBe('/');
  });
  it('uses no green on player screens', async () => {
    const { container } = render(<Game initial={live()} />);
    expect(container.innerHTML).not.toMatch(/green-/);
    vi.stubGlobal('fetch', respond(200, { reveal: reveal(1, 850000, 800000, 1.06), results: null }));
    guess('800000');
    await screen.findByText(strings.priceLabel);
    expect(container.innerHTML).not.toMatch(/green-/);
    cleanup();
    const r = render(<Game initial={live({ reveals: cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06)), results })} />);
    expect(r.container.innerHTML).not.toMatch(/green-/);
  });

  describe("zor mode", () => {
    const zorCars = [1, 2, 3, 4, 5].map((n) => ({ id: `zcar-${n}`, position: n, photos: [] as string[] }));
    const zor = (over: Record<string, unknown> = {}) =>
      ({ status: "live", date: "2026-12-07", mode: "zor", cars: zorCars, reveals: [], results: null, mosaic: null, ...over }) as never;
    const zreveal = (n: number) => ({ ...reveal(n, 850000, 800000, 1.06), carId: `zcar-${n}`, title: `Zor Araç ${n}` });

    it("shows photos, the hint and the Zor tag, with no title or details", () => {
      render(<Game initial={zor()} />);
      expect(screen.getByText(strings.zorHint)).toBeTruthy();
      expect(strings.zorTag).toBe("Hard Mode");
      expect(screen.getByText(strings.zorTag)).toBeTruthy();
      expect(screen.getByText("Araba 1 / 5")).toBeTruthy();
      expect(screen.queryByRole("table")).toBeNull();
      expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    });
    it("reveals the title after a guess", async () => {
      vi.stubGlobal("fetch", respond(200, { reveal: zreveal(1), results: null }));
      render(<Game initial={zor()} />);
      guess("800000");
      await waitFor(() => expect(screen.getByText("Zor Araç 1")).toBeTruthy());
    });
    it("regular reveal does not show the title", async () => {
      vi.stubGlobal("fetch", respond(200, { reveal: reveal(1, 850000, 800000, 1.06), results: null }));
      render(<Game initial={live()} />);
      guess("800000");
      await screen.findByText(strings.priceLabel);
      expect(screen.queryByText("Test Araba 1")).toBeNull();
    });
    it("zor results: tag, no link to /zor", () => {
      const all = zorCars.map((c, i) => zreveal(i + 1));
      render(<Game initial={zor({ reveals: all, results })} zorOpen />);
      expect(screen.getByText(strings.zorTag)).toBeTruthy();
      expect(screen.queryByRole("link", { name: strings.zorResultsLink })).toBeNull();
    });
    it("regular results link to /zor only when zorOpen", () => {
      const all = cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06));
      render(<Game initial={live({ reveals: all, results })} zorOpen />);
      expect(screen.getByRole("link", { name: strings.zorResultsLink }).getAttribute("href")).toBe("/zor");
      cleanup();
      render(<Game initial={live({ reveals: all, results })} />);
      expect(screen.queryByRole("link", { name: strings.zorResultsLink })).toBeNull();
    });
  });

  describe("past day", () => {
    const pastLive = (over: Record<string, unknown> = {}) => live({ date: "2026-12-10", ...over } as never);
    const all = cars.map((c, i) => reveal(i + 1, 850000, 800000, 1.06));

    it("posts the guess to /api/late-guess and shows the date note", async () => {
      const fetchMock = respond(200, { reveal: reveal(1, 1650000, 1400000, 1.18), results: null });
      vi.stubGlobal("fetch", fetchMock);
      render(<Game initial={pastLive()} past />);
      expect(screen.getByText("10.12.2026 · Yarış #01")).toBeTruthy();
      guess("1400000");
      await waitFor(() => expect(screen.getByText("1.650.000 TL")).toBeTruthy());
      expect(fetchMock.mock.calls[0][0]).toBe("/api/late-guess");
      expect(screen.getByText("10.12.2026 · Yarış #01")).toBeTruthy();
      expect(screen.getByText(/40 kişiden/).textContent).toBe("O gün oynasaydın 40 kişiden 4. olurdun");
    });
    it("results: archive rank line, no countdown, no zor link, link to the archive", () => {
      render(<Game initial={pastLive({ reveals: all, results })} past zorOpen />);
      expect(screen.getByText(/2\.418 kişiden/).textContent).toBe("O gün oynasaydın 2.418 kişiden 532. olurdun");
      expect(screen.queryByText(strings.countdownTitle)).toBeNull();
      expect(screen.queryByRole("link", { name: strings.zorResultsLink })).toBeNull();
      expect(screen.getByRole("link", { name: strings.archiveTitle }).getAttribute("href")).toBe("/gecmis");
      expect(screen.queryByRole("link", { name: strings.anaSayfa })).toBeNull();
    });
    it("results finished on the day: normal wording, still the archive link and no countdown", () => {
      render(<Game initial={pastLive({ reveals: all, results, resultsOnDay: true })} past zorOpen />);
      expect(screen.getByText(/2\.418 kişiden/).textContent).toBe("2.418 kişiden 532. oldun");
      expect(screen.queryByText(/O gün oynasaydın/)).toBeNull();
      expect(screen.getByRole("region", { name: strings.scoreChartLabel })).toBeTruthy();
      expect(screen.queryByText(strings.countdownTitle)).toBeNull();
      expect(screen.getByRole("link", { name: strings.archiveTitle }).getAttribute("href")).toBe("/gecmis");
      expect(screen.queryByRole("link", { name: strings.anaSayfa })).toBeNull();
    });
    it("shares an on-day result without the archive tag, a late one with it", async () => {
      const share = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, "share", { value: share, configurable: true });
      try {
        render(<Game initial={pastLive({ reveals: all, results, resultsOnDay: true })} past />);
        fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.paylas) }));
        await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
        expect(share.mock.calls[0][0].text).not.toContain(strings.archiveShareTag);
        cleanup();
        render(<Game initial={pastLive({ reveals: all, results })} past />);
        fireEvent.click(screen.getByRole("button", { name: new RegExp(strings.paylas) }));
        await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
        expect(share.mock.calls[1][0].text).toContain(strings.archiveShareTag);
      } finally {
        delete (navigator as unknown as { share?: unknown }).share;
      }
    });
  });
});
