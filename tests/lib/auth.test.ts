// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isAdminEmail, isAdminUser, isExtensionToken, requireAdmin, requireAdminSession } from '@/lib/supabase/auth';

// requireAdmin reads the session from next/headers; give it a jar holding a malformed cookie.
vi.mock('next/headers', () => ({
  cookies: async () => ({
    getAll: () => [{ name: 'sb-127-auth-token', value: '%E0%A4%A' }],
    set: () => {},
  }),
}));

const TOKEN = 'x'.repeat(16) + 'y'.repeat(16) + 'z';

afterEach(() => vi.unstubAllEnvs());

describe('isAdminEmail', () => {
  it('matches ADMIN_EMAIL case-insensitively', () => {
    vi.stubEnv('ADMIN_EMAIL', 'Owner@Example.com');
    expect(isAdminEmail('owner@example.com')).toBe(true);
    expect(isAdminEmail(' OWNER@EXAMPLE.COM ')).toBe(true);
  });
  it('rejects other, empty and missing emails', () => {
    vi.stubEnv('ADMIN_EMAIL', 'owner@example.com');
    expect(isAdminEmail('other@example.com')).toBe(false);
    expect(isAdminEmail('')).toBe(false);
    expect(isAdminEmail(null)).toBe(false);
    expect(isAdminEmail(undefined)).toBe(false);
  });
  it('fails closed when ADMIN_EMAIL is unset or empty', () => {
    vi.stubEnv('ADMIN_EMAIL', '');
    expect(isAdminEmail('')).toBe(false);
    expect(isAdminEmail('owner@example.com')).toBe(false);
  });
});

describe('isExtensionToken', () => {
  it('accepts the right bearer token', () => {
    vi.stubEnv('EXTENSION_TOKEN', TOKEN);
    expect(isExtensionToken(`Bearer ${TOKEN}`)).toBe(true);
  });
  it('rejects wrong, malformed and missing headers', () => {
    vi.stubEnv('EXTENSION_TOKEN', TOKEN);
    expect(isExtensionToken(`Bearer ${TOKEN.slice(0, -1)}!`)).toBe(false);
    expect(isExtensionToken(`Bearer ${TOKEN}x`)).toBe(false);
    expect(isExtensionToken(TOKEN)).toBe(false);
    expect(isExtensionToken(null)).toBe(false);
  });
  it('is false when the env var is unset or shorter than 32 chars', () => {
    vi.stubEnv('EXTENSION_TOKEN', '');
    expect(isExtensionToken('Bearer ')).toBe(false);
    vi.stubEnv('EXTENSION_TOKEN', 'short');
    expect(isExtensionToken('Bearer short')).toBe(false);
  });
});

describe('requireAdmin', () => {
  it('passes with a valid extension token', async () => {
    vi.stubEnv('EXTENSION_TOKEN', TOKEN);
    const req = new Request('http://localhost/api/admin/x', { headers: { authorization: `Bearer ${TOKEN}` } });
    await expect(requireAdmin(req)).resolves.toBeUndefined();
  });
  it('throws a 401 JSON response without credentials', async () => {
    vi.stubEnv('EXTENSION_TOKEN', TOKEN);
    const err = await requireAdmin(new Request('http://localhost/api/admin/x')).catch((e) => e);
    expect(err).toBeInstanceOf(Response);
    expect(err.status).toBe(401);
    expect(await err.json()).toEqual({ error: 'unauthorized' });
  });
});

describe('isAdminUser', () => {
  const admin = 'owner@example.com';
  it('requires the admin address and a confirmed email', () => {
    vi.stubEnv('ADMIN_EMAIL', admin);
    expect(isAdminUser({ email: admin, email_confirmed_at: '2026-12-07T00:00:00Z' })).toBe(true);
    expect(isAdminUser({ email: admin, email_confirmed_at: null })).toBe(false);
    expect(isAdminUser({ email: admin })).toBe(false);
    expect(isAdminUser({ email: 'x@example.com', email_confirmed_at: '2026-12-07T00:00:00Z' })).toBe(false);
    expect(isAdminUser(null)).toBe(false);
  });
});

describe('requireAdmin with a malformed cookie', () => {
  it('yields a 401, not a throw of another kind', async () => {
    vi.stubEnv('EXTENSION_TOKEN', TOKEN);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    const req = new Request('http://localhost/api/admin/x', { headers: { cookie: 'a=%E0%A4%A; b=%' } });
    const err = await requireAdmin(req).catch((e) => e);
    expect(err).toBeInstanceOf(Response);
    expect(err.status).toBe(401);
  });
});

describe('requireAdminSession', () => {
  it('rejects a valid extension token: only the admin session passes', async () => {
    vi.stubEnv('EXTENSION_TOKEN', TOKEN);
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:54321');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon');
    const req = new Request('http://localhost/api/admin/x', { headers: { authorization: `Bearer ${TOKEN}` } });
    const err = await requireAdminSession(req).catch((e) => e);
    expect(err).toBeInstanceOf(Response);
    expect(err.status).toBe(401);
    expect(await err.json()).toEqual({ error: 'unauthorized' });
  });
});
