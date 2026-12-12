import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isValidPid, PID_COOKIE } from '@/lib/player';
import { submitLateGuess } from '@/server/archive';

const STATUS = { invalid_guess: 400, not_found: 404, not_open: 409 } as const;

export async function POST(request: NextRequest): Promise<NextResponse> {
  const pid = request.cookies.get(PID_COOKIE)?.value;
  if (!isValidPid(pid)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_guess' }, { status: 400 });
  }
  const { carId, guess } = (body && typeof body === 'object' ? body : {}) as { carId?: unknown; guess?: unknown };
  if (typeof carId !== 'string' || typeof guess !== 'number' || !Number.isFinite(guess)) {
    return NextResponse.json({ error: 'invalid_guess' }, { status: 400 });
  }

  const result = await submitLateGuess(createAdminClient(), pid, carId, guess);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: STATUS[result.error] });
  return NextResponse.json({ reveal: result.reveal, results: result.results });
}
