// @vitest-environment node
import { describe, it, expect } from "vitest";
import { assign, cellMeans, compose, toLab, type Rgb, type Tile } from "@/server/mosaic/match";

function solid(color: Rgb, side: number, group: string): Tile {
  const pixels = new Uint8Array(side * side * 3);
  for (let i = 0; i < side * side; i++) pixels.set(color, i * 3);
  return { pixels, side, mean: color, group };
}

/** A cols×rows image of `tile`-px cells, each one flat colour. */
function flatImage(colors: Rgb[], cols: number, tile: number): Uint8Array {
  const rows = colors.length / cols;
  const w = cols * tile;
  const out = new Uint8Array(w * rows * tile * 3);
  for (let y = 0; y < rows * tile; y++) {
    for (let x = 0; x < w; x++) out.set(colors[Math.floor(y / tile) * cols + Math.floor(x / tile)], (y * w + x) * 3);
  }
  return out;
}

const RED: Rgb = [220, 30, 30];
const BLUE: Rgb = [30, 40, 210];

describe("toLab", () => {
  it("white is L 100, black is L 0, both without colour", () => {
    const [l, a, b] = toLab([255, 255, 255]);
    expect(l).toBeCloseTo(100, 0);
    expect(Math.abs(a)).toBeLessThan(0.5);
    expect(Math.abs(b)).toBeLessThan(0.5);
    expect(toLab([0, 0, 0])).toEqual([0, 0, 0]);
  });
});

describe("cellMeans", () => {
  it("averages each cell", () => {
    const img = flatImage([RED, BLUE], 2, 4);
    expect(cellMeans(img, 8, 2, 1, 4)).toEqual([RED, BLUE]);
  });
});

describe("assign", () => {
  it("each cell gets the tile closest in colour", () => {
    const tiles = [solid(BLUE, 4, "b"), solid(RED, 4, "r")];
    expect(assign([RED, BLUE], 2, tiles, { radius: 0 })).toEqual([1, 0]);
  });

  it("the same photo is never placed next to itself when another fits", () => {
    const tiles = [solid(RED, 4, "p1"), solid(RED, 4, "p1"), solid([210, 40, 40], 4, "p2")];
    const picks = assign([RED, RED, RED, RED], 4, tiles, { radius: 1 });
    const groups = picks.map((i) => tiles[i].group);
    for (let i = 1; i < groups.length; i++) expect(groups[i]).not.toBe(groups[i - 1]);
  });

  it("a fixed cell keeps its tile, and its neighbours avoid that photo", () => {
    const tiles = [solid(RED, 4, "a"), solid([200, 40, 40], 4, "b")];
    const picks = assign([RED, RED, RED], 3, tiles, { radius: 1, fixed: new Map([[1, 1]]) });
    expect(picks[1]).toBe(1);
    expect(picks[0]).toBe(0);
    expect(picks[2]).toBe(0);
  });

  it("a cell limited to some tiles only gets one of those", () => {
    const tiles = [solid(RED, 4, "a"), solid(BLUE, 4, "b")];
    expect(assign([RED], 1, tiles, { radius: 0, allowed: () => [1] })).toEqual([1]);
  });

  it("same input, same mosaic", () => {
    const tiles = [RED, BLUE, [120, 120, 40] as Rgb, [30, 200, 60] as Rgb].map((c, i) => solid(c, 4, `g${i}`));
    const cells: Rgb[] = Array.from({ length: 30 }, (_, i) => [(i * 37) % 256, (i * 91) % 256, (i * 53) % 256]);
    expect(assign(cells, 6, tiles, { radius: 2 })).toEqual(assign(cells, 6, tiles, { radius: 2 }));
  });
});

describe("compose", () => {
  it("with full overlay the result is the big picture; with none, the colour-shifted photo", () => {
    const target = flatImage([RED, BLUE], 2, 4);
    const tiles = [solid([100, 100, 100], 4, "g")];
    const means = cellMeans(target, 8, 2, 1, 4);
    const full = new Uint8Array(target.length);
    compose(full, target, 2, 1, 4, [0, 0], tiles, means, { shift: 0, overlay: 1, gap: 0 });
    expect(Array.from(full)).toEqual(Array.from(target));
    const shifted = new Uint8Array(target.length);
    compose(shifted, target, 2, 1, 4, [0, 0], tiles, means, { shift: 1, overlay: 0, gap: 0 });
    expect(Array.from(shifted.slice(0, 3))).toEqual(RED);
  });

  it("draws a darker line between tiles", () => {
    const target = flatImage([RED], 1, 4);
    const out = new Uint8Array(target.length);
    compose(out, target, 1, 1, 4, [0], [solid(RED, 4, "g")], [RED], { shift: 0, overlay: 0, gap: 1 });
    expect(out[0]).toBeLessThan(RED[0]); // top-left corner pixel is on the line
    expect(out[(1 * 4 + 1) * 3]).toBe(RED[0]); // inside the tile
  });

  it("resizes tiles of another size to the cell size", () => {
    const target = flatImage([RED], 1, 4);
    const out = new Uint8Array(target.length);
    compose(out, target, 1, 1, 4, [0], [solid(BLUE, 8, "g")], [RED], { shift: 0, overlay: 0, gap: 0 });
    expect(Array.from(out.slice(0, 3))).toEqual(BLUE);
  });
});
