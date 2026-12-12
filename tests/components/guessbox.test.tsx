import { describe, it, expect, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { GuessBox } from "@/components/game/GuessBox";
import { strings } from "@/lib/strings";

afterEach(cleanup);

/** Types key by key, the way a browser does: each keystroke is a change event on the current value. */
function typeKeys(input: HTMLInputElement, text: string) {
  for (const ch of text) fireEvent.change(input, { target: { value: input.value + ch } });
}

describe("GuessBox", () => {
  it.each([
    ["1.4m", 1_400_000], ["1,5 milyon", 1_500_000], ["850 bin", 850_000], ["1400000", 1_400_000],
  ])("keystrokes %s submit as %i", (text, value) => {
    const onSubmit = vi.fn();
    render(<GuessBox onSubmit={onSubmit} disabled={false} />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    typeKeys(input, text);
    fireEvent.click(screen.getByRole("button", { name: strings.tahminEt }));
    expect(onSubmit).toHaveBeenCalledWith(value);
  });
  it("uses no green", () => {
    const { container } = render(<GuessBox onSubmit={() => {}} disabled={false} />);
    expect(container.innerHTML).not.toMatch(/green-/);
  });
  it("regroups when backspacing, and submits what it shows", () => {
    const onSubmit = vi.fn();
    render(<GuessBox onSubmit={onSubmit} disabled={false} />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    typeKeys(input, "3131515");
    expect(input.value).toBe("3.131.515");
    fireEvent.change(input, { target: { value: input.value.slice(0, -1) } });
    expect(input.value).toBe("313.151");
    fireEvent.change(input, { target: { value: input.value.slice(0, -1) } });
    expect(input.value).toBe("31.315");
    fireEvent.click(screen.getByRole("button", { name: strings.tahminEt }));
    expect(onSubmit).toHaveBeenCalledWith(31_315);
  });
  it("formats thousands while typing", () => {
    render(<GuessBox onSubmit={() => {}} disabled={false} />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(input.getAttribute("inputmode")).toBe("numeric");
    fireEvent.change(input, { target: { value: "1400000" } });
    expect(input.value).toBe("1.400.000");
  });
  it("shows too-small error and does not submit", () => {
    const onSubmit = vi.fn();
    render(<GuessBox onSubmit={onSubmit} disabled={false} />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "500" } });
    fireEvent.click(screen.getByRole("button", { name: strings.tahminEt }));
    expect(screen.getByText(strings.errorTooSmall)).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });
  it("shows empty error", () => {
    render(<GuessBox onSubmit={() => {}} disabled={false} />);
    fireEvent.click(screen.getByRole("button", { name: strings.tahminEt }));
    expect(screen.getByText(strings.errorEmpty)).toBeTruthy();
  });
  const type = (v: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value: v } });
  const btn = () => screen.getByRole("button", { name: strings.tahminEt }) as HTMLButtonElement;

  it("double click with a pending promise submits once and locks; resolve unlocks", async () => {
    let resolve!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    render(<GuessBox onSubmit={onSubmit} disabled={false} />);
    type("1400000");
    fireEvent.click(btn());
    fireEvent.click(btn());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith(1400000);
    expect(btn().disabled).toBe(true);
    await act(async () => { resolve(); });
    expect(btn().disabled).toBe(false);
  });
  it("unlocks when the promise rejects", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    let reject!: (e: Error) => void;
    const onSubmit = vi.fn(() => new Promise<void>((_, r) => { reject = r; }));
    render(<GuessBox onSubmit={onSubmit} disabled={false} />);
    type("1400000");
    fireEvent.click(btn());
    expect(btn().disabled).toBe(true);
    await act(async () => { reject(new Error("boom")); });
    expect(btn().disabled).toBe(false);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
  it("sync onSubmit unlocks right after the call", () => {
    const onSubmit = vi.fn();
    render(<GuessBox onSubmit={onSubmit} disabled={false} />);
    type("1400000");
    fireEvent.click(btn());
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(btn().disabled).toBe(false);
  });
  it("is locked whenever disabled is true", () => {
    const onSubmit = vi.fn();
    const { rerender } = render(<GuessBox onSubmit={onSubmit} disabled={true} />);
    expect(btn().disabled).toBe(true);
    fireEvent.submit(btn().closest("form")!);
    expect(onSubmit).not.toHaveBeenCalled();
    rerender(<GuessBox onSubmit={onSubmit} disabled={false} />);
    expect(btn().disabled).toBe(false);
  });
  it("does not set state after unmount", async () => {
    let resolve!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((r) => { resolve = r; }));
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<GuessBox onSubmit={onSubmit} disabled={false} />);
    type("1400000");
    fireEvent.click(btn());
    unmount();
    await act(async () => { resolve(); });
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
