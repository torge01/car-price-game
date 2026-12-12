// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const getTodayState = vi.fn();

vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ io: async () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/server/game", () => ({ getTodayState: (...a: unknown[]) => getTodayState(...a) }));
vi.mock("@/components/game/StartScreen", () => ({ StartScreen: () => null }));

import { TodayStart } from "@/app/page";

const live = { status: "live", date: "2026-12-07", cars: [], reveals: [], results: null, mosaic: null };

beforeEach(() => { getTodayState.mockReset(); });

describe("home page", () => {
  it("still renders when the zor state throws, with the zor door closed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getTodayState.mockImplementation(async (_db, _pid, _now, mode) => {
      if (mode === "zor") throw new Error("zor boom");
      return live;
    });
    const el = (await TodayStart()) as { props: { zor: unknown } };
    expect(el.props.zor).toEqual({ status: "none" });
  });
  it("passes the same now to both calls", async () => {
    getTodayState.mockResolvedValue(live);
    await TodayStart();
    expect(getTodayState).toHaveBeenCalledTimes(2);
    const nows = getTodayState.mock.calls.map((c) => c[2]);
    expect(nows[0]).toBeInstanceOf(Date);
    expect(nows[0]).toBe(nows[1]);
  });
  it("still throws when the regular state throws", async () => {
    getTodayState.mockImplementation(async (_db, _pid, _now, mode) => {
      if (mode === "zor") return live;
      throw new Error("regular boom");
    });
    await expect(TodayStart()).rejects.toThrow("regular boom");
  });
});
