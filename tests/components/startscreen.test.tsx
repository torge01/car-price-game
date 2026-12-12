import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { strings } from "@/lib/strings";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
vi.mock("next/link", () => ({ default: ({ href, children, ...p }: any) => <a href={href} {...p}>{children}</a> }));

import { StartScreen } from "@/components/game/StartScreen";
import { cars, reveal, results, live } from "../helpers/gameFixtures";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/** The title and the bottom text and buttons, laid over the mosaic like a poster (no card). */
const card = () => screen.getByRole("heading", { level: 1 }).closest("[data-poster]")!;
const mosaic = { base: "https://x/photos/mosaic/2026-12-07/abc", start: "https://x/photos/car1.webp" };

describe("StartScreen", () => {
  it("not played: Başla links to the game", () => {
    render(<StartScreen state={live()} />);
    expect(screen.getByRole("link", { name: strings.basla }).getAttribute("href")).toBe("/oyna");
    expect(screen.getByText(strings.howTo[0])).toBeTruthy();
  });
  it("halfway: Devam et and progress", () => {
    render(<StartScreen state={live({ reveals: [reveal(1, 850000, 800000, 1.06), reveal(2, 1, 1, 1)] })} />);
    expect(screen.getByRole("link", { name: strings.devamEt }).getAttribute("href")).toBe("/oyna");
    expect(screen.getByText("2 / 3 araba tahmin edildi")).toBeTruthy();
  });
  it("finished: score, share, results link", () => {
    render(<StartScreen state={live({ reveals: cars.map((c, i) => reveal(i + 1, 1, 1, 1)), results })} />);
    expect(screen.getByText("×1,31")).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.paylas })).toBeTruthy();
    expect(screen.getByRole("link", { name: strings.sonuclariGor }).getAttribute("href")).toBe("/oyna");
  });
  it("finished: rank line with rank, none without", () => {
    const reveals = cars.map((c, i) => reveal(i + 1, 1, 1, 1));
    const { unmount } = render(<StartScreen state={live({ reveals, results })} />);
    expect(screen.getByText(/2\.418 kişiden/)).toBeTruthy();
    unmount();
    render(<StartScreen state={live({ reveals, results: { ...results, rank: null } })} />);
    expect(screen.queryByText(/kişiden/)).toBeNull();
  });
  it("not live: coming soon, no start button", () => {
    render(<StartScreen state={{ status: "not_live", date: "2026-12-07", mode: "regular" }} />);
    expect(screen.getByText(strings.yakinda)).toBeTruthy();
    expect(screen.queryByRole("link", { name: strings.basla })).toBeNull();
  });

  it("title: ¿Kaça Gider? with Gider? picked out in yellow", () => {
    render(<StartScreen state={live()} />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toBe("¿Kaça Gider?");
    expect(h1.querySelector(".text-yellow-400")!.textContent).toBe("Gider?");
  });
  it("finished: the countdown is shown in its light poster style", () => {
    render(<StartScreen state={live({ reveals: cars.map((c, i) => reveal(i + 1, 1, 1, 1)), results })} />);
    expect(screen.getByRole("timer").closest("section")!.dataset.variant).toBe("poster");
  });
  it("no mosaic for today: the card shows right away", () => {
    render(<StartScreen state={live()} />);
    expect(card().className).not.toContain("opacity-0");
  });
  it("first visit of the day: the card waits for the zoom, and the day is remembered", () => {
    render(<StartScreen state={live({ mosaic })} />);
    expect(card().className).toContain("opacity-0");
    expect(localStorage.getItem("mosaic-seen")).toBe("2026-12-07");
  });
  it("returning the same day: no zoom, the card shows right away", () => {
    localStorage.setItem("mosaic-seen", "2026-12-07");
    render(<StartScreen state={live({ mosaic })} />);
    expect(card().className).not.toContain("opacity-0");
  });
  it("date line: dd.mm.yyyy and the race number", () => {
    render(<StartScreen state={live({ date: "2026-12-12" })} />);
    expect(screen.getByText(`12.12.2026 · Yarış #03 · ${strings.readyLine}`)).toBeTruthy();
  });
});
