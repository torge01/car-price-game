import { timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { createServerClient, type CookieOptions } from '@supabase/ssr';

/** True only for the owner's address. Fails closed when ADMIN_EMAIL is unset or empty. */
export function isAdminEmail(email: string | null | undefined): boolean {
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (!admin || !email) return false;
  return email.trim().toLowerCase() === admin;
}

/** A signed-in user counts as admin only with the admin's address AND a confirmed email. */
export function isAdminUser(user: { email?: string | null; email_confirmed_at?: string | null } | null | undefined): boolean {
  return !!user && isAdminEmail(user.email) && !!user.email_confirmed_at;
}

const MIN_TOKEN_LENGTH = 32;

/** `Authorization: Bearer <EXTENSION_TOKEN>`, compared in constant time. */
export function isExtensionToken(header: string | null): boolean {
  const token = process.env.EXTENSION_TOKEN;
  if (!token || token.length < MIN_TOKEN_LENGTH || !header) return false;
  const expected = Buffer.from(`Bearer ${token}`);
  const given = Buffer.from(header);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

type CookieToSet = { name: string; value: string; options?: CookieOptions };

function supabaseEnv(): { url: string; anon: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) throw new Error('NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set');
  return { url, anon };
}

/** Supabase auth client bound to the current request's cookies (server components, route handlers). */
export async function createAuthClient() {
  const jar = await cookies();
  const { url, anon } = supabaseEnv();
  return createServerClient(url, anon, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll(list: CookieToSet[]) {
        try {
          for (const c of list) jar.set(c.name, c.value, c.options);
        } catch {
          // Called from a server component, where cookies are read-only: the proxy refreshes sessions.
        }
      },
    },
  });
}

/** Email of the signed-in admin, or null (not signed in, or signed in as someone else). */
export async function getAdminEmail(): Promise<string | null> {
  const { data } = await (await createAuthClient()).auth.getUser();
  return isAdminUser(data.user) ? data.user!.email! : null;
}

/**
 * Route-handler guard (call from the handler, the session comes from the request cookies): passes for the admin's session or a valid extension token,
 * otherwise throws a 401 `Response` (see `unauthorizedResponse`).
 */
export async function requireAdmin(req: Request): Promise<void> {
  if (isExtensionToken(req.headers.get('authorization'))) return;
  try {
    // next/headers cookies are writable in route handlers, so refreshed tokens are persisted.
    const { data } = await (await createAuthClient()).auth.getUser();
    if (isAdminUser(data.user)) return;
  } catch {
    // no request context, bad cookies, auth outage: fall through to 401
  }
  throw Response.json({ error: 'unauthorized' }, { status: 401 });
}

/**
 * Like `requireAdmin` but ONLY the admin's browser session counts; the extension token is refused.
 * For routes that mutate existing cars (least privilege: the extension can create drafts, nothing more).
 */
export async function requireAdminSession(req: Request): Promise<void> {
  void req; // the session comes from the request cookies (next/headers)
  try {
    const { data } = await (await createAuthClient()).auth.getUser();
    if (isAdminUser(data.user)) return;
  } catch {
    // no request context, bad cookies, auth outage: fall through to 401
  }
  throw Response.json({ error: 'unauthorized' }, { status: 401 });
}

/** In a route handler: `try { await requireAdmin(req) } catch (e) { return asResponse(e) }`. */
export function asResponse(e: unknown): Response {
  if (e instanceof Response) return e;
  throw e;
}
