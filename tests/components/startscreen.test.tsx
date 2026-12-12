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
const none = { status: "none" } as const;
const mosaic = { base: "https://x/photos/mosaic/2026-12-07/abc", start: "https://x/photos/car1.webp" };

describe("StartScreen", () => {
  it("not played: Başla links to the game", () => {
    render(<StartScreen state={live()} zor={none} />);
    expect(screen.getByRole("link", { name: strings.basla }).getAttribute("href")).toBe("/oyna");
    expect(screen.getByText(strings.howTo[0])).toBeTruthy();
  });
  it("halfway: Devam et and progress", () => {
    render(<StartScreen state={live({ reveals: [reveal(1, 850000, 800000, 1.06), reveal(2, 1, 1, 1)] })} zor={none} />);
    expect(screen.getByRole("link", { name: strings.devamEt }).getAttribute("href")).toBe("/oyna");
    expect(screen.getByText("2 / 3 araba tahmin edildi")).toBeTruthy();
  });
  it("finished: score, share, results link", () => {
    render(<StartScreen state={live({ reveals: cars.map((c, i) => reveal(i + 1, 1, 1, 1)), results })} zor={none} />);
    expect(screen.getByText("×1,31")).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.paylas })).toBeTruthy();
    expect(screen.getByRole("link", { name: strings.sonuclariGor }).getAttribute("href")).toBe("/oyna");
  });
  it("finished: rank line with rank, none without", () => {
    const reveals = cars.map((c, i) => reveal(i + 1, 1, 1, 1));
    const { unmount } = render(<StartScreen state={live({ reveals, results })} zor={none} />);
    expect(screen.getByText(/2\.418 kişiden/)).toBeTruthy();
    unmount();
    render(<StartScreen state={live({ reveals, results: { ...results, rank: null } })} zor={none} />);
    expect(screen.queryByText(/kişiden/)).toBeNull();
  });
  it("not live: coming soon, no start button", () => {
    render(<StartScreen state={{ status: "not_live", date: "2026-12-07", mode: "regular" }} zor={none} />);
    expect(screen.getByText(strings.yakinda)).toBeTruthy();
    expect(screen.queryByRole("link", { name: strings.basla })).toBeNull();
  });

  it("title: ¿Kaça Gider? with Gider? picked out in yellow", () => {
    render(<StartScreen state={live()} zor={none} />);
    const h1 = screen.getByRole("heading", { level: 1 });
    expect(h1.textContent).toBe("¿Kaça Gider?");
    expect(h1.querySelector(".text-yellow-400")!.textContent).toBe("Gider?");
  });
  it("finished: the countdown is shown in its light poster style", () => {
    render(<StartScreen state={live({ reveals: cars.map((c, i) => reveal(i + 1, 1, 1, 1)), results })} zor={none} />);
    expect(screen.getByRole("timer").closest("section")!.dataset.variant).toBe("poster");
  });
  it("no mosaic for today: the card shows right away", () => {
    render(<StartScreen state={live()} zor={none} />);
    expect(card().className).not.toContain("opacity-0");
  });
  it("first visit of the day: the card waits for the zoom, and the day is remembered", () => {
    render(<StartScreen state={live({ mosaic })} zor={none} />);
    expect(card().className).toContain("opacity-0");
    expect(localStorage.getItem("mosaic-seen")).toBe("2026-12-07");
  });
  it("returning the same day: no zoom, the card shows right away", () => {
    localStorage.setItem("mosaic-seen", "2026-12-07");
    render(<StartScreen state={live({ mosaic })} zor={none} />);
    expect(card().className).not.toContain("opacity-0");
  });
  it("date line: dd.mm.yyyy and the race number", () => {
    render(<StartScreen state={live({ date: "2026-12-12" })} zor={none} />);
    expect(screen.getByText(`12.12.2026 · Yarış #03 · ${strings.readyLine}`)).toBeTruthy();
  });

  describe("Zor mod door", () => {
    it("open: a link to /zor with title and sub", () => {
      render(<StartScreen state={live()} zor={{ status: "open" }} />);
      const a = screen.getByRole("link", { name: /Kendini Zorlamak/ });
      expect(a.textContent).toContain("Kendini Zorlamak Mı İstiyorsun?");
      expect(a.getAttribute("href")).toBe("/zor");
      expect(a.textContent).toBe("Kendini Zorlamak Mı İstiyorsun?");
    });
    it("progress: shows 3 / 5", () => {
      render(<StartScreen state={live()} zor={{ status: "progress", done: 3, total: 5 }} />);
      expect(screen.getByRole("link", { name: /Kendini Zorlamak/ }).textContent).toContain("3 / 5");
    });
    it("finished: shows the score", () => {
      render(<StartScreen state={live({ reveals: cars.map((c, i) => reveal(i + 1, 1, 1, 1)), results })} zor={{ status: "finished", score: 1.62 }} />);
      expect(screen.getByRole("link", { name: /Kendini Zorlamak/ }).textContent).toContain("×1,62");
    });
    it("none: dimmed text, not a link", () => {
      render(<StartScreen state={live()} zor={none} />);
      expect(screen.getByText(strings.zorNone)).toBeTruthy();
      expect(screen.queryByRole("link", { name: /Kendini Zorlamak/ })).toBeNull();
    });
    it("is red, with a caution sign in its corner", () => {
      render(<StartScreen state={live()} zor={{ status: "open" }} />);
      const a = screen.getByRole("link", { name: /Kendini Zorlamak/ });
      expect(a.className).toContain("bg-red-600");
      expect(a.querySelector("svg[data-caution]")).toBeTruthy();
    });
    it("also under Galeri Toplanıyor", () => {
      render(<StartScreen state={{ status: "not_live", date: "2026-12-07", mode: "regular" }} zor={{ status: "open" }} />);
      expect(screen.getByRole("link", { name: /Kendini Zorlamak/ }).getAttribute("href")).toBe("/zor");
    });
  });

  it("the archive door shows in live, finished and not-live states", () => {
    const check = () => {
      const a = screen.getByRole("link", { name: /Arşiv/ });
      expect(a.getAttribute("href")).toBe("/gecmis");
      expect(a.className).toContain("bg-loki");
      expect(a.querySelector("svg[data-calendar]")).toBeTruthy();
      expect(a.textContent).toBe(strings.archiveTitle); // the title alone, no "son 30 gün" (owner, Chat 13)
    };
    const { unmount } = render(<StartScreen state={live()} zor={none} />);
    check(); unmount();
    const r = render(<StartScreen state={live({ reveals: cars.map((c, i) => reveal(i + 1, 1, 1, 1)), results })} zor={none} />);
    check(); r.unmount();
    render(<StartScreen state={{ status: "not_live", date: "2026-12-07", mode: "regular" }} zor={none} />);
    check();
  });
});
