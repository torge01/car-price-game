// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ADMIN = 'owner@example.com';
const db = {};
let sessionUser: { email: string; email_confirmed_at: string } | null = null;
const ensure = vi.fn();

vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => db }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: sessionUser } }) } }) }));
vi.mock('@/server/mosaic/build', () => ({ ensureDayMosaic: (...a: unknown[]) => ensure(...a) }));

const route = await import('@/app/api/admin/mosaic/route');
const post = (body: unknown) =>
  route.POST(new Request('http://localhost/api/admin/mosaic', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));

beforeEach(() => {
  sessionUser = null;
  ensure.mockReset().mockResolvedValue('built');
  vi.stubEnv('ADMIN_EMAIL', ADMIN);
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
});

describe('POST /api/admin/mosaic', () => {
  it('needs the admin session', async () => {
    expect((await post({ date: '2026-12-12' })).status).toBe(401);
    expect(ensure).not.toHaveBeenCalled();
  });
  it('rejects a missing or malformed date', async () => {
    sessionUser = { email: ADMIN, email_confirmed_at: '2026-12-07T00:00:00Z' };
    for (const b of [{}, { date: '2026-13-01' }, { date: 5 }]) expect((await post(b)).status).toBe(400);
  });
  it('rebuilds the day and says what happened', async () => {
    sessionUser = { email: ADMIN, email_confirmed_at: '2026-12-07T00:00:00Z' };
    const r = await post({ date: '2026-12-12' });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ result: 'built' });
    expect(ensure).toHaveBeenCalledWith(db, '2026-12-12', { force: true });
  });
});
