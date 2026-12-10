// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';

const ensure = vi.fn();
const jobs: Promise<unknown>[] = [];
const db = {};
vi.mock('next/server', () => ({ after: (fn: () => Promise<unknown>) => { jobs.push(fn()); } }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => db }));
vi.mock('@/server/mosaic/build', () => ({ ensureDayMosaic: (...a: unknown[]) => ensure(...a) }));

const { buildMissingLater } = await import('@/server/mosaic/refresh');

beforeEach(() => {
  ensure.mockReset().mockResolvedValue('built');
  jobs.length = 0;
});

describe('buildMissingLater', () => {
  it('after the page is sent, builds each full day whose mosaic is missing; ready days are left alone', async () => {
    buildMissingLater({ '2026-12-12': { ready: false, url: null }, '2026-12-13': { ready: true, url: 'u' } });
    await Promise.all(jobs);
    expect(ensure).toHaveBeenCalledTimes(1);
    expect(ensure).toHaveBeenCalledWith(db, '2026-12-12');
  });
  it('a failing build is logged, not thrown', async () => {
    ensure.mockRejectedValueOnce(new Error('boom'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    buildMissingLater({ '2026-12-12': { ready: false, url: null } });
    await expect(Promise.all(jobs)).resolves.toBeDefined();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
  it('nothing missing, nothing scheduled', () => {
    buildMissingLater({ '2026-12-13': { ready: true, url: 'u' } });
    expect(jobs).toHaveLength(0);
  });
});
