import 'server-only';
import { after } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { istanbulDate } from '@/lib/day';
import { ensureDayMosaic } from './build';

/**
 * After the response is sent, makes the mosaic of the changed car's day if that day is complete and its current
 * mosaic doesn't exist yet. Past days are left alone. Failures are logged; the owner can rebuild from the admin.
 */
export function refreshMosaicLater(carId: string): void {
  after(async () => {
    try {
      const db = createAdminClient();
      const { data, error } = await db.from('cars').select('play_date').eq('id', carId).maybeSingle();
      if (error) throw error;
      const date = data?.play_date as string | null | undefined;
      if (!date || date < istanbulDate()) return;
      await ensureDayMosaic(db, date);
    } catch (e) {
      console.error(`mosaic refresh after a change to car ${carId} failed`, e);
    }
  });
}

/**
 * After the admin page is sent, builds the mosaic of each full day that has none yet (the first time after going
 * live, or when a background build failed), so "being made" on the page is true and the next visit shows it.
 */
export function buildMissingLater(status: Record<string, { ready: boolean; url: string | null }>): void {
  const missing = Object.entries(status).filter(([, s]) => !s.ready).map(([date]) => date);
  if (missing.length === 0) return;
  after(async () => {
    const db = createAdminClient();
    for (const date of missing) {
      try {
        await ensureDayMosaic(db, date);
      } catch (e) {
        console.error(`mosaic build of ${date} from the admin page failed`, e);
      }
    }
  });
}
