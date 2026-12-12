// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from "vitest";

const getArchiveShelf = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/cache", () => ({ io: async () => {} }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/server/archive", () => ({ getArchiveShelf: (...a: unknown[]) => getArchiveShelf(...a) }));
vi.mock("@/components/archive/ArchiveShelf", () => ({ ArchiveShelf: () => null }));

import { ArchiveShelfPage } from "@/app/gecmis/page";

beforeEach(() => getArchiveShelf.mockReset());

describe("/gecmis page", () => {
  it("renders the shelf from getArchiveShelf", async () => {
    const days = [{ date: "2026-12-11", regular: { status: "open" }, zor: null }];
    getArchiveShelf.mockResolvedValue(days);
    const el = await ArchiveShelfPage();
    expect(getArchiveShelf).toHaveBeenCalledTimes(1);
    expect((el as { props: { days: unknown } }).props.days).toEqual(days);
  });
});
