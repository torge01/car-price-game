import { describe, it, expect } from "vitest";
import { zorDoor } from "@/lib/zorDoor";
import type { TodayState } from "@/lib/types";
import { reveal, results } from "../helpers/gameFixtures";

const zor = (over: Record<string, unknown> = {}) =>
  ({ status: "live", date: "2026-12-07", mode: "zor", cars: [1, 2, 3, 4, 5].map((n) => ({ id: `car-${n}` })), reveals: [], results: null, mosaic: null, ...over }) as unknown as TodayState;

describe("zorDoor", () => {
  it("not live: none", () => {
    expect(zorDoor({ status: "not_live", date: "2026-12-07", mode: "zor" })).toEqual({ status: "none" });
  });
  it("live, nothing played: open", () => {
    expect(zorDoor(zor())).toEqual({ status: "open" });
  });
  it("live, some revealed: progress", () => {
    expect(zorDoor(zor({ reveals: [reveal(1, 1, 1, 1), reveal(2, 1, 1, 1), reveal(3, 1, 1, 1)] }))).toEqual({ status: "progress", done: 3, total: 5 });
  });
  it("results: finished with the score", () => {
    expect(zorDoor(zor({ reveals: [reveal(1, 1, 1, 1)], results }))).toEqual({ status: "finished", score: 1.31 });
  });
});
