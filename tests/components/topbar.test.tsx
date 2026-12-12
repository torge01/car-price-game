import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { TopBar } from "@/components/game/TopBar";

afterEach(cleanup);

describe("top bar (v0 gearbox design)", () => {
  it("shows the gear shifter in the gear of the current car", () => {
    render(<TopBar label="Araba 2 / 5" gear={2} />);
    expect(screen.getByRole("img", { name: "Vites 2" })).toBeTruthy();
    expect(screen.getByText("Araba 2 / 5")).toBeTruthy();
    expect(screen.queryByRole("img", { name: "Yavaşla uyarısı" })).toBeNull();
  });

  it("5th gear: the slow-down sign blinks next to the shifter", () => {
    render(<TopBar label="Araba 5 / 5" gear={5} />);
    expect(screen.getByRole("img", { name: "Vites 5" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Yavaşla uyarısı" })).toBeTruthy();
  });

  it("cooling down after the last guess: no sign, rev bar dropped", () => {
    const { container } = render(<TopBar label="Araba 5 / 5" gear={5} cooling />);
    expect(screen.queryByRole("img", { name: "Yavaşla uyarısı" })).toBeNull();
    expect((container.querySelector("[data-rev]") as HTMLElement).style.getPropertyValue("--rev")).toBe("0.03");
  });

  it("no gear (results, coming soon): no shifter, no rev bar", () => {
    const { container } = render(<TopBar label="11 Aralık" gear={null} />);
    expect(screen.queryByRole("img", { name: /Vites/ })).toBeNull();
    expect(container.querySelector("[data-rev]")).toBeNull();
  });

  it("title: ¿Kaça Gider? with Gider? in yellow, linking home", () => {
    render(<TopBar label={null} gear={null} />);
    const link = screen.getByRole("link", { name: "¿Kaça Gider?" });
    expect(link.getAttribute("href")).toBe("/");
    expect(link.querySelector(".text-yellow-400")!.textContent).toBe("Gider?");
  });

  it("shows the tag next to the label", () => {
    const { container } = render(<TopBar label="Araba 1 / 5" gear={1} tag="Hard Mode" />);
    expect(screen.getByText("Hard Mode")).toBeTruthy();
    expect(container.querySelector("header svg[data-caution]")).toBeTruthy();
    expect(screen.getByText("Araba 1 / 5")).toBeTruthy();
  });

  it("shows a note under the label, also together with a tag", () => {
    render(<TopBar label="Araba 1 / 5" gear={1} note="10.12.2026 · Yarış #01" />);
    expect(screen.getByText("10.12.2026 · Yarış #01")).toBeTruthy();
    cleanup();
    render(<TopBar label="Araba 1 / 5" gear={1} tag="Hard Mode" note="10.12.2026 · Yarış #01" />);
    expect(screen.getByText("Hard Mode")).toBeTruthy();
    expect(screen.getByText("Araba 1 / 5")).toBeTruthy();
    expect(screen.getByText("10.12.2026 · Yarış #01")).toBeTruthy();
  });
});
