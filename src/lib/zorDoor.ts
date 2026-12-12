import type { TodayState } from "./types";

/** What the Zor mod door on the start screen shows. */
export type ZorDoor =
  | { status: "none" }
  | { status: "open" }
  | { status: "progress"; done: number; total: number }
  | { status: "finished"; score: number };

export function zorDoor(state: TodayState): ZorDoor {
  if (state.status !== "live") return { status: "none" };
  if (state.results) return { status: "finished", score: state.results.score };
  const total = state.cars.length;
  const done = state.reveals.filter((r) => state.cars.some((c) => c.id === r.carId)).length;
  return done > 0 ? { status: "progress", done, total } : { status: "open" };
}
