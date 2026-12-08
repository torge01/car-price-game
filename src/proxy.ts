import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { isAdminUser } from '@/lib/supabase/auth';
import { isValidPid, PID_COOKIE, PID_MAX_AGE } from '@/lib/player';

/**
 * Gives every anonymous browser a player id (`pid`, UUID v4). The cookie is set on the response and
 * also forwarded on the current request, so server components rendered in this very request see it.
 * (Next 16 renamed `middleware` to `proxy`.)
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  if (isGuardedAdminPath(request.nextUrl.pathname)) return adminGuard(request);
  return withPid(request);
}

const ADMIN_OPEN_PATHS = ['/admin/login', '/admin/auth/callback'];

function isGuardedAdminPath(pathname: string): boolean {
  if (pathname !== '/admin' && !pathname.startsWith('/admin/')) return false;
  return !ADMIN_OPEN_PATHS.some((p) => pathname === p || pathname === `${p}/`);
}

/** /admin/* needs a Supabase session whose email is the admin's; otherwise go to the login page. */
async function adminGuard(request: NextRequest): Promise<NextResponse> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const toLogin = () => NextResponse.redirect(new URL('/admin/login', request.url));
  if (!url || !anon) return toLogin();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        // Session refresh: forward new cookies to this request and set them on the response.
        for (const c of list) request.cookies.set(c.name, c.value);
        response = NextResponse.next({ request });
        for (const c of list) response.cookies.set(c.name, c.value, c.options);
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  if (!isAdminUser(data.user)) return toLogin();
  response.headers.set('cache-control', 'private, no-store');
  return response;
}

function withPid(request: NextRequest): NextResponse {
  if (isValidPid(request.cookies.get(PID_COOKIE)?.value)) return NextResponse.next();

  const pid = crypto.randomUUID();
  const kept = (request.headers.get('cookie') ?? '')
    .split(';')
    .map((c) => c.trim())
    .filter((c) => c && !c.startsWith(`${PID_COOKIE}=`));
  const headers = new Headers(request.headers);
  headers.set('cookie', [...kept, `${PID_COOKIE}=${pid}`].join('; '));

  const res = NextResponse.next({ request: { headers } });
  res.cookies.set(PID_COOKIE, pid, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: PID_MAX_AGE,
  });
  return res;
}

export const config = {
  // Pages only: skips _next, anything with a file extension, and all /api routes (incl. /api/cron).
  matcher: ['/((?!_next/|api/|.*\\..*).*)'],
};
