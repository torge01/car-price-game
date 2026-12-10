import { describe, it, expect } from "vitest";
import { assignPhotos, luminance, tileColors } from "@/lib/mosaic";

describe("mosaic", () => {
  it("brightness: black 0, white 1", () => {
    expect(luminance([0, 0, 0])).toBe(0);
    expect(luminance([255, 255, 255])).toBeCloseTo(1);
  });

  it("averages each tile's colour", () => {
    // 2×1 tiles of 2×2 pixels: left tile red, right tile half white / half black.
    const px = (r: number, g: number, b: number) => [r, g, b, 255];
    const row0 = [...px(255, 0, 0), ...px(255, 0, 0), ...px(255, 255, 255), ...px(0, 0, 0)];
    const row1 = [...px(255, 0, 0), ...px(255, 0, 0), ...px(255, 255, 255), ...px(0, 0, 0)];
    const [left, right] = tileColors(new Uint8ClampedArray([...row0, ...row1]), 2, 1, 2);
    expect(left).toEqual([255, 0, 0]);
    expect(right).toEqual([127.5, 127.5, 127.5]);
  });

  it("dark spots get dark photos, bright spots bright ones; same input, same mosaic", () => {
    const photos = [0.1, 0.15, 0.2, 0.8, 0.85, 0.9];
    const pick = assignPhotos([0, 0, 1, 1], photos, 7);
    expect(pick.slice(0, 2).every((i) => i <= 2)).toBe(true);
    expect(pick.slice(2).every((i) => i >= 3)).toBe(true);
    expect(assignPhotos([0, 0, 1, 1], photos, 7)).toEqual(pick);
  });

  it("no photos: no picks; unmeasured photos still get used", () => {
    expect(assignPhotos([0.5, 0.2], [])).toEqual([-1, -1]);
    expect(assignPhotos([0.5], [null])).toEqual([0]);
  });
});
