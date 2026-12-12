// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const SENTINEL = new Error("NEXT_REDIRECT");
const redirect = vi.fn(() => { throw SENTINEL; });
const getTodayState = vi.fn();

vi.mock("next/navigation", () => ({ redirect: (...a: unknown[]) => (redirect as (...x: unknown[]) => never)(...a) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ io: async () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/server/game", () => ({ getTodayState: (...a: unknown[]) => getTodayState(...a) }));
vi.mock("@/components/game/Game", () => ({ Game: () => null }));

import { TodayZorGame } from "@/app/zor/page";

beforeEach(() => { redirect.mockClear(); getTodayState.mockReset(); });

describe("/zor page", () => {
  it("redirects to the start screen when not live", async () => {
    getTodayState.mockResolvedValue({ status: "not_live", date: "2026-12-07", mode: "zor" });
    await expect(TodayZorGame()).rejects.toThrow(SENTINEL);
    expect(redirect).toHaveBeenCalledWith("/");
  });
  it("renders the game when live and asks for the zor set", async () => {
    getTodayState.mockResolvedValue({ status: "live", date: "2026-12-07", mode: "zor", cars: [], reveals: [], results: null, mosaic: null });
    await TodayZorGame();
    expect(redirect).not.toHaveBeenCalled();
    expect(getTodayState.mock.calls[0][3]).toBe("zor");
  });
});
