// Labelled marks for the daily-score axis (results gauge and hill).
import { SCORE_AXIS_MAX, scorePosition } from "@/lib/histogram";

/** A labelled mark on a chart axis. pos is 0..1 across the chart. */
export type AxisTick = { pos: number; label: string; strong?: boolean };

/** Daily score: ×1 (perfect) .. ×SCORE_AXIS_MAX and beyond. */
export function scoreAxisTicks(): AxisTick[] {
  return [1, 1.5, 2, SCORE_AXIS_MAX].map((m) => ({
    pos: scorePosition(m),
    label: m === SCORE_AXIS_MAX ? `×${m}+` : `×${String(m).replace(".", ",")}`,
    strong: m === 1,
  }));
}
