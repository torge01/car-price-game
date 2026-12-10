import { createHash, timingSafeEqual } from 'node:crypto';
import { createAdminClient } from '@/lib/supabase/admin';
import { istanbulDate } from '@/lib/day';
import { purgeOldMosaics, purgeOldPhotos, purgeStaleUploads } from '@/server/cleanup';

export const maxDuration = 60;

/** Daily retention sweep. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. Fails closed when the secret is unset. */
export async function GET(req: Request): Promise<Response> {
  if (!authorized(req.headers.get('authorization'))) return Response.json({ error: 'unauthorized' }, { status: 401 });
  try {
    const db = createAdminClient();
    const today = istanbulDate();
    const photos = await purgeOldPhotos(db, today);
    const uploads = await purgeStaleUploads(db, today);
    const mosaics = await purgeOldMosaics(db, today);
    return Response.json({ photos, uploads, mosaics });
  } catch (e) {
    console.error('cleanup failed', e);
    return Response.json({ error: 'cleanup_failed' }, { status: 500 });
  }
}

function authorized(header: string | null): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  // Hash both sides so timingSafeEqual always compares equal-length buffers.
  const given = createHash('sha256').update(header).digest();
  const expected = createHash('sha256').update(`Bearer ${secret}`).digest();
  return timingSafeEqual(given, expected);
}
