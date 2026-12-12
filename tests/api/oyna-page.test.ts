// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const SENTINEL = new Error("NEXT_REDIRECT");
const redirect = vi.fn(() => { throw SENTINEL; });
const getTodayState = vi.fn();
const isSetLive = vi.fn(async () => false);

vi.mock("next/navigation", () => ({ redirect: (...a: unknown[]) => (redirect as (...x: unknown[]) => never)(...a) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ io: async () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/server/game", () => ({ getTodayState: (...a: unknown[]) => getTodayState(...a), isSetLive: (...a: unknown[]) => (isSetLive as (...x: unknown[]) => Promise<boolean>)(...a) }));
vi.mock("@/components/game/Game", () => ({ Game: () => null }));

import { TodayGame } from "@/app/oyna/page";

beforeEach(() => { redirect.mockClear(); getTodayState.mockReset(); isSetLive.mockReset(); isSetLive.mockResolvedValue(false); });

describe("/oyna page", () => {
  it("oyna redirects to the start screen when not live", async () => {
    getTodayState.mockResolvedValue({ status: "not_live", date: "2026-12-07" });
    await expect(TodayGame()).rejects.toThrow(SENTINEL);
    expect(redirect).toHaveBeenCalledWith("/");
  });
  it("renders the game when live", async () => {
    getTodayState.mockResolvedValue({ status: "live", date: "2026-12-07", cars: [], reveals: [], results: null, mosaic: null });
    await TodayGame();
    expect(redirect).not.toHaveBeenCalled();
  });
  it("renders with zorOpen false when isSetLive throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    getTodayState.mockResolvedValue({ status: "live", date: "2026-12-07", cars: [], reveals: [], results: null, mosaic: null });
    isSetLive.mockRejectedValue(new Error("zor boom"));
    const el = (await TodayGame()) as { props: { zorOpen: boolean } };
    expect(el.props.zorOpen).toBe(false);
  });
});
