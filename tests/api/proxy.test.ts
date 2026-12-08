// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { config, proxy } from '@/proxy';

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function page(cookie?: string): NextRequest {
  return new NextRequest('http://localhost/', { headers: cookie ? { cookie } : {} });
}

/** Header the downstream handler sees: NextResponse.next({request:{headers}}) encodes it as x-middleware-request-*. */
function forwardedCookie(res: Response): string | null {
  return res.headers.get('x-middleware-request-cookie');
}

describe('proxy (pid cookie)', () => {
  it('mints a pid, sets it on the response and forwards it to the current request', async () => {
    const res = await proxy(page());
    const set = res.cookies.get('pid');
    expect(set?.value).toMatch(UUID_V4);
    expect(set).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/', maxAge: 60 * 60 * 24 * 365 * 2 });
    expect(forwardedCookie(res)).toBe(`pid=${set!.value}`);
  });

  it('keeps other cookies when forwarding the new pid', async () => {
    const res = await proxy(page('a=1; b=2'));
    const pid = res.cookies.get('pid')!.value;
    expect(forwardedCookie(res)).toBe(`a=1; b=2; pid=${pid}`);
  });

  it('leaves a valid pid alone', async () => {
    const pid = randomUUID();
    const res = await proxy(page(`pid=${pid}`));
    expect(res.cookies.get('pid')).toBeUndefined();
    expect(forwardedCookie(res)).toBeNull();
  });

  it('replaces an invalid pid with a fresh one', async () => {
    const res = await proxy(page('x=1; pid=garbage'));
    const pid = res.cookies.get('pid')!.value;
    expect(pid).toMatch(UUID_V4);
    expect(forwardedCookie(res)).toBe(`x=1; pid=${pid}`);
  });

  it('excludes _next, static files, and /api from the matcher', () => {
    const re = new RegExp(`^${config.matcher[0]}$`);
    expect(re.test('/')).toBe(true);
    expect(re.test('/admin/login')).toBe(true);
    expect(re.test('/_next/static/x.js')).toBe(false);
    expect(re.test('/favicon.ico')).toBe(false);
    expect(re.test('/api/cron/cleanup')).toBe(false);
    expect(re.test('/api/guess')).toBe(false);
  });
});

describe('proxy (/admin guard)', () => {
  afterEach(() => vi.unstubAllEnvs());

  const admin = (path: string) => new NextRequest(`http://localhost${path}`);

  it('redirects /admin without a session to the login page', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    for (const path of ['/admin', '/admin/new', '/admin/cars/abc']) {
      const res = await proxy(admin(path));
      expect(res.status).toBe(307);
      expect(new URL(res.headers.get('location')!).pathname).toBe('/admin/login');
    }
  });

  it('leaves the login page and the auth callback open', async () => {
    for (const path of ['/admin/login', '/admin/auth/callback']) {
      const res = await proxy(admin(path));
      expect(res.headers.get('location')).toBeNull();
    }
  });
});
