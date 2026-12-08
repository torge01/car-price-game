import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { Histogram } from "@/components/game/Histogram";

afterEach(cleanup);
const bins = Array.from({ length: 20 }, (_, i) => i + 1);
const base = { title: "HERKES NASIL TAHMİN ETTİ", bins, dots: null, youPos: 0.4, leftLabel: "165B", rightLabel: "16,5M" };

describe("Histogram", () => {
  it("draws one bar per bin", () => {
    const { container } = render(<Histogram {...base} />);
    expect(container.querySelectorAll("rect.bar").length).toBe(20);
    expect(container.querySelectorAll("circle.dot").length).toBe(0);
  });
  it("draws dots instead of bars", () => {
    const { container } = render(<Histogram {...base} dots={[0.1, 0.5, 0.9]} />);
    expect(container.querySelectorAll("circle.dot").length).toBe(3);
    expect(container.querySelectorAll("rect.bar").length).toBe(0);
  });
  it("shows Sen tag, labels and answer line", () => {
    const { container } = render(<Histogram {...base} answerPos={0.5} centerLabel="1,65M" centerSubLabel="CEVAP" />);
    expect(screen.getByText("Sen")).toBeTruthy();
    expect(screen.getByText("165B")).toBeTruthy();
    expect(screen.getByText("CEVAP")).toBeTruthy();
    expect(container.querySelector("line.answer")).toBeTruthy();
    expect(container.querySelector("svg")!.getAttribute("viewBox")).toBeTruthy();
  });
  it("omits answer line when answerPos missing", () => {
    const { container } = render(<Histogram {...base} />);
    expect(container.querySelector("line.answer")).toBeNull();
  });
});
