import { createAdminClient } from '@/lib/supabase/admin';
import { asResponse, requireAdminSession } from '@/lib/supabase/auth';
import { isCalendarDate } from '@/lib/day';
import { readJson } from '@/server/admin/http';
import { ensureDayMosaic } from '@/server/mosaic/build';

export const maxDuration = 60;

/** Rebuilds a day's start-screen mosaic now (the admin's "rebuild" button). */
export async function POST(req: Request): Promise<Response> {
  try {
    await requireAdminSession(req);
  } catch (e) {
    return asResponse(e);
  }
  const parsed = await readJson(req);
  if ('response' in parsed) return parsed.response;
  const date = (parsed.body as { date?: unknown } | null)?.date;
  if (!isCalendarDate(date)) return Response.json({ error: 'invalid_body' }, { status: 400 });
  try {
    return Response.json({ result: await ensureDayMosaic(createAdminClient(), date, { force: true }) });
  } catch (e) {
    console.error('mosaic rebuild failed', e);
    return Response.json({ error: 'mosaic_failed' }, { status: 500 });
  }
}
