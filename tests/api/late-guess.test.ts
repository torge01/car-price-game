// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { addDays, istanbulDate } from '@/lib/day';
import { resetDb, seedDay, testDb } from '../helpers/db';

const db = testDb();
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => db }));

const { POST } = await import('@/app/api/late-guess/route');

const PRICES = [1_650_000, 800_000, 950_000, 1_200_000, 2_000_000];

function req(body: unknown, cookie?: string, raw = false): NextRequest {
  return new NextRequest('http://localhost/api/late-guess', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: raw ? (body as string) : JSON.stringify(body),
  });
}

beforeEach(async () => {
  await resetDb(db);
});

describe('POST /api/late-guess', () => {
  it('returns 200 with reveal for a valid late guess on a past car', async () => {
    const [carId] = await seedDay(db, addDays(istanbulDate(), -1), PRICES);
    const res = await POST(req({ carId, guess: 1_500_000 }, `pid=${randomUUID()}`));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.reveal.carId).toBe(carId);
    expect(json.reveal.price).toBe(1_650_000);
    expect(json.reveal.guess).toBe(1_500_000);
    expect(json).toHaveProperty('results');
  });

  it('returns 401 without a pid cookie', async () => {
    const [carId] = await seedDay(db, addDays(istanbulDate(), -1), PRICES);
    const res = await POST(req({ carId, guess: 1_500_000 }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'unauthorized' });
  });

  it('returns 401 with a non-UUID pid cookie', async () => {
    const [carId] = await seedDay(db, addDays(istanbulDate(), -1), PRICES);
    expect((await POST(req({ carId, guess: 1_500_000 }, 'pid=not-a-uuid'))).status).toBe(401);
    expect((await POST(req({ carId, guess: 1_500_000 }, 'pid=6fa459ea-ee8a-11e3-ac10-0800200c9a66'))).status).toBe(401);
  });

  it('returns 400 invalid_guess for a string guess', async () => {
    const [carId] = await seedDay(db, addDays(istanbulDate(), -1), PRICES);
    const res = await POST(req({ carId, guess: '1500000' }, `pid=${randomUUID()}`));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_guess' });
  });

  it('returns 400 invalid_guess for non-number, non-string-carId and out-of-range guesses', async () => {
    const [carId] = await seedDay(db, addDays(istanbulDate(), -1), PRICES);
    const c = `pid=${randomUUID()}`;
    for (const body of [{ carId, guess: null }, { carId }, { carId: 5, guess: 1000 }, { carId, guess: 0 }, { carId, guess: 1.5 }, [], null]) {
      const res = await POST(req(body, c));
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect(await res.json()).toEqual({ error: 'invalid_guess' });
    }
  });

  it('returns 400 for malformed JSON', async () => {
    const res = await POST(req('{nope', `pid=${randomUUID()}`, true));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'invalid_guess' });
  });

  it('returns 404 not_found for a malformed car id', async () => {
    await seedDay(db, addDays(istanbulDate(), -1), PRICES);
    const res = await POST(req({ carId: 'not-a-uuid', guess: 1_000_000 }, `pid=${randomUUID()}`));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });

  it('returns 404 not_found for an unknown car', async () => {
    await seedDay(db, addDays(istanbulDate(), -1), PRICES);
    const res = await POST(req({ carId: randomUUID(), guess: 1_000_000 }, `pid=${randomUUID()}`));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: 'not_found' });
  });

  it('returns 409 not_open for a car from today', async () => {
    const [carId] = await seedDay(db, istanbulDate(), PRICES);
    const res = await POST(req({ carId, guess: 1_500_000 }, `pid=${randomUUID()}`));
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'not_open' });
  });
});
