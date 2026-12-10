import { describe, it, expect } from "vitest";
import { LAYOUTS, NEAR_SPAN, TILE, nearWindow, startCell, variantFor, type Variant } from "@/lib/mosaic";

const variants: Variant[] = ["tall", "wide"];

describe("mosaic layout", () => {
  it("output sizes: tall 1120×2440 for phones, wide 1920×1080 for computers", () => {
    expect([LAYOUTS.tall.cols * TILE, LAYOUTS.tall.rows * TILE]).toEqual([1120, 2440]);
    expect([LAYOUTS.wide.cols * TILE, LAYOUTS.wide.rows * TILE]).toEqual([1920, 1080]);
  });

  it.each(variants)("%s: the start cell is on the car picture and inside the grid", (v) => {
    const { col, row } = startCell(v);
    const { cols, rows, car } = LAYOUTS[v];
    expect(col).toBeGreaterThanOrEqual(0);
    expect(row).toBeGreaterThanOrEqual(0);
    expect(col).toBeLessThan(cols);
    expect(row).toBeLessThan(rows);
    const cx = (col + 0.5) * TILE;
    const cy = (row + 0.5) * TILE;
    expect(cx).toBeGreaterThan(car.x);
    expect(cx).toBeLessThan(car.x + car.size);
    expect(cy).toBeGreaterThan(car.y);
    expect(cy).toBeLessThan(car.y + car.size);
  });

  it.each(variants)("%s: the close-up window is inside the grid and holds the start cell", (v) => {
    const { col0, row0 } = nearWindow(v);
    const { col, row } = startCell(v);
    const { cols, rows } = LAYOUTS[v];
    expect(col0).toBeGreaterThanOrEqual(0);
    expect(row0).toBeGreaterThanOrEqual(0);
    expect(col0 + NEAR_SPAN).toBeLessThanOrEqual(cols);
    expect(row0 + NEAR_SPAN).toBeLessThanOrEqual(rows);
    expect(col).toBeGreaterThanOrEqual(col0);
    expect(col).toBeLessThan(col0 + NEAR_SPAN);
    expect(row).toBeGreaterThanOrEqual(row0);
    expect(row).toBeLessThan(row0 + NEAR_SPAN);
  });

  it.each(variants)("%s: the car's roof sits below the title (at least 22 percent down the picture)", (v) => {
    const { rows, car } = LAYOUTS[v];
    const roof = car.y + 0.39 * car.size; // the roof is 39 % down the car square
    expect(roof / (rows * TILE)).toBeGreaterThanOrEqual(0.22);
  });

  it("phones get the tall picture, computers the wide one", () => {
    expect(variantFor(390, 844)).toBe("tall");
    expect(variantFor(1440, 900)).toBe("wide");
  });
});
