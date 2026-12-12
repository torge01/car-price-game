// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const SENTINEL = new Error("NEXT_REDIRECT");
const redirect = vi.fn(() => { throw SENTINEL; });
const getPastDayState = vi.fn();

vi.mock("next/navigation", () => ({ redirect: (...a: unknown[]) => (redirect as (...x: unknown[]) => never)(...a) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ io: async () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/server/archive", () => ({ getPastDayState: (...a: unknown[]) => getPastDayState(...a) }));
vi.mock("@/components/game/Game", () => ({ Game: () => null }));

import { PastDayGame } from "@/app/gecmis/[date]/page";
import { PastZorGame } from "@/app/gecmis/[date]/zor/page";

const live = (mode: string) => ({ status: "live", date: "2026-12-10", mode, cars: [], reveals: [], results: null, mosaic: null });

beforeEach(() => { redirect.mockClear(); getPastDayState.mockReset(); });

describe("/gecmis/[date] pages", () => {
  it("redirects to the archive when there is no such day", async () => {
    getPastDayState.mockResolvedValue(null);
    await expect(PastDayGame({ date: "2026-12-10" })).rejects.toThrow(SENTINEL);
    expect(redirect).toHaveBeenCalledWith("/gecmis");
  });
  it("renders the regular game for a live day", async () => {
    getPastDayState.mockResolvedValue(live("regular"));
    const el = await PastDayGame({ date: "2026-12-10" });
    expect((el as { props: { past?: boolean } }).props.past).toBe(true);
    expect(redirect).not.toHaveBeenCalled();
    expect(getPastDayState.mock.calls[0].slice(2, 4)).toEqual(["2026-12-10", "regular"]);
  });
  it("zor page redirects on null and asks for the zor set", async () => {
    getPastDayState.mockResolvedValue(null);
    await expect(PastZorGame({ date: "2026-12-10" })).rejects.toThrow(SENTINEL);
    expect(redirect).toHaveBeenCalledWith("/gecmis");
    getPastDayState.mockResolvedValue(live("zor"));
    const zel = await PastZorGame({ date: "2026-12-10" });
    expect((zel as { props: { past?: boolean } }).props.past).toBe(true);
    expect(getPastDayState.mock.calls[1].slice(2, 4)).toEqual(["2026-12-10", "zor"]);
  });
});
