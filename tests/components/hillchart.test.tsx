import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { HillChart } from "@/components/game/HillChart";

afterEach(cleanup);

describe("HillChart", () => {
  it("draws a hill, dots on one line, the answer and Sen", () => {
    const { container } = render(
      <HillChart bins={[0, 2, 5, 2, 0]} dots={[0.2, 0.5, 0.8]} youPos={0.4} answerPos={0.5}
        band={[0.4, 0.6]} leftLabel="ucuz" rightLabel="pahalı" caption="Koyu alandakiler senden daha yakın tahmin etti" ariaLabel="x" />,
    );
    expect(container.querySelector("path.hill")).toBeTruthy();
    expect(container.querySelector("path.band")).toBeTruthy();
    const cys = [...container.querySelectorAll("circle.dot")].map((c) => c.getAttribute("cy"));
    expect(new Set(cys).size).toBe(1);
    expect(container.querySelector("line.answer")).toBeTruthy();
    expect(screen.getByText("Sen")).toBeTruthy();
    expect(screen.getByText("Cevap")).toBeTruthy();
    expect(screen.getByText("ucuz")).toBeTruthy();
  });
  it("draws no hill when bins is null", () => {
    const { container } = render(
      <HillChart bins={null} dots={[0.3]} youPos={0.3} band={null} leftLabel="a" rightLabel="b" caption={null} ariaLabel="x" />,
    );
    expect(container.querySelector("path.hill")).toBeNull();
    expect(container.querySelector("circle.dot")).toBeTruthy();
  });
  it("keeps the Sen tag inside the chart at the edges", () => {
    for (const youPos of [0, 1]) {
      const { container, unmount } = render(
        <HillChart bins={null} dots={null} youPos={youPos} band={null} leftLabel="a" rightLabel="b" caption={null} ariaLabel="x" />,
      );
      const tag = container.querySelector("rect.you-tag")!;
      const x = Number(tag.getAttribute("x"));
      const w = Number(tag.getAttribute("width"));
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(300);
      unmount();
    }
  });
});
