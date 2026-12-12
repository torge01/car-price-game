import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { strings } from "@/lib/strings";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
vi.mock("next/link", () => ({ default: ({ href, children, ...p }: any) => <a href={href} {...p}>{children}</a> }));

import { ArchiveShelf } from "@/components/archive/ArchiveShelf";
import type { ShelfDay } from "@/lib/types";

afterEach(cleanup);

const days: ShelfDay[] = [
  { date: "2026-12-11", regular: { status: "open" }, zor: { status: "progress", done: 2, total: 5 } },
  { date: "2026-12-10", regular: { status: "finished", score: 1.31 }, zor: null },
];

describe("ArchiveShelf", () => {
  it("shows the title, a card per day and the way home", () => {
    render(<ArchiveShelf days={days} />);
    expect(screen.getByText(strings.archiveTitle)).toBeTruthy();
    expect(screen.getByText("11.12.2026 · Yarış #02")).toBeTruthy();
    expect(screen.getByText("10.12.2026 · Yarış #01")).toBeTruthy();
    expect(screen.getByRole("link", { name: strings.anaSayfa }).getAttribute("href")).toBe("/");
  });
  it("open row: Oyna, links to the day", () => {
    render(<ArchiveShelf days={days} />);
    const a = screen.getByRole("link", { name: new RegExp(`${strings.archiveRegular}.*${strings.archivePlay}`) });
    expect(a.getAttribute("href")).toBe("/gecmis/2026-12-11");
  });
  it("zor progress row: tag, Devam · done / total, links to the zor day", () => {
    render(<ArchiveShelf days={days} />);
    const a = screen.getByRole("link", { name: new RegExp(strings.zorTag) });
    expect(a.getAttribute("href")).toBe("/gecmis/2026-12-11/zor");
    expect(a.textContent).toContain("Devam · 2 / 5");
  });
  it("finished row: the multiplier in yellow, still a link; no zor row when not live", () => {
    render(<ArchiveShelf days={days} />);
    const m = screen.getByText("×1,31");
    expect(m.className).toContain("text-yellow-400");
    expect(m.closest("a")!.getAttribute("href")).toBe("/gecmis/2026-12-10");
    expect(document.querySelectorAll('a[href="/gecmis/2026-12-10/zor"]').length).toBe(0);
  });
  it("no days: the empty text", () => {
    render(<ArchiveShelf days={[]} />);
    expect(screen.getByText(strings.archiveEmpty)).toBeTruthy();
  });
});
