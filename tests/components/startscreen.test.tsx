import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { strings } from "@/lib/strings";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
vi.mock("next/link", () => ({ default: ({ href, children, ...p }: any) => <a href={href} {...p}>{children}</a> }));

import { StartScreen } from "@/components/game/StartScreen";
import { cars, reveal, results, live } from "../helpers/gameFixtures";

afterEach(cleanup);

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
    render(<StartScreen state={{ status: "not_live", date: "2026-12-07" }} />);
    expect(screen.getByText(strings.yakinda)).toBeTruthy();
    expect(screen.queryByRole("link", { name: strings.basla })).toBeNull();
  });
});
