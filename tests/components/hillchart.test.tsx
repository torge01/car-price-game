import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { HillChart, type AxisTick } from "@/components/game/HillChart";

afterEach(cleanup);

const ticks: AxisTick[] = [
  { pos: 0, label: "563 bin" },
  { pos: 0.5, label: "Cevap", strong: true },
  { pos: 1, label: "5,07 mn" },
];
const base = { youLabel: "Sen", ticks, best: "center" as const, leftHint: "ucuz", rightHint: "pahalı", caption: null, ariaLabel: "x" };

describe("HillChart", () => {
  it("draws a hill, dots on one line, the answer, the axis labels and Sen", () => {
    const { container } = render(
      <HillChart {...base} bins={[0, 2, 5, 2, 0]} dots={[0.2, 0.5, 0.8]} youPos={0.4} answerPos={0.5}
        band={[0.4, 0.6]} caption="Koyu alandakiler senden daha yakın tahmin etti" />,
    );
    expect(container.querySelector("path.hill")).toBeTruthy();
    expect(container.querySelector("path.band")).toBeTruthy();
    const cys = [...container.querySelectorAll("circle.dot")].map((c) => c.getAttribute("cy"));
    expect(new Set(cys).size).toBe(1);
    expect(container.querySelector("line.answer")).toBeTruthy();
    expect(screen.getByText("Sen")).toBeTruthy();
    expect(screen.getByText("Cevap")).toBeTruthy();
    expect(screen.getByText("563 bin")).toBeTruthy();
    expect(screen.getByText("5,07 mn")).toBeTruthy();
    expect(screen.getByText("← ucuz")).toBeTruthy();
    expect(screen.getByText("pahalı →")).toBeTruthy();
    expect(container.querySelectorAll("g.tick")).toHaveLength(3);
  });
  it("draws no hill when bins is null", () => {
    const { container } = render(<HillChart {...base} bins={null} dots={[0.3]} youPos={0.3} band={null} />);
    expect(container.querySelector("path.hill")).toBeNull();
    expect(container.querySelector("circle.dot")).toBeTruthy();
  });
  it("keeps the Sen pin inside the chart at the edges and hides the hint it covers", () => {
    for (const youPos of [0, 1]) {
      const { container, unmount } = render(
        <HillChart {...base} youLabel="Sen · 2 mn" bins={null} dots={null} youPos={youPos} band={null} />,
      );
      const tag = container.querySelector("rect.you-tag")!;
      const x = Number(tag.getAttribute("x"));
      const w = Number(tag.getAttribute("width"));
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(300);
      const hints = [...container.querySelectorAll("text.hint")].map((t) => t.textContent);
      expect(hints).toEqual(youPos === 0 ? ["pahalı →"] : ["← ucuz"]);
      unmount();
    }
  });
});
