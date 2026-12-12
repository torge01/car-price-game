import { execSync } from 'node:child_process';
import { createClient } from '@supabase/supabase-js';
import type { Db } from '@/lib/supabase/admin';
import { assertLocalSupabase } from './localGuard';

type Conn = { url: string; key: string };
let conn: Conn | null = null;

/** Local Supabase URL + service-role key: from env, else from `supabase status` (never committed). */
function connection(): Conn {
  if (conn) return conn;
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    try {
      const out = execSync('npx supabase status -o env', { stdio: ['ignore', 'pipe', 'ignore'], timeout: 30_000 }).toString();
      const env = Object.fromEntries(
        out.split('\n').map((l) => l.match(/^([A-Z_]+)="?(.*?)"?$/)).filter((m): m is RegExpMatchArray => !!m).map((m) => [m[1], m[2]]),
      );
      url = url ?? env.API_URL;
      key = key ?? env.SERVICE_ROLE_KEY;
    } catch {
      /* fall through to the error below */
    }
  }
  if (!url || !key) {
    throw new Error(
      'Local Supabase is not reachable. Run `npx supabase start` (Docker must be running), or set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.',
    );
  }
  assertLocalSupabase(url);
  conn = { url, key };
  return conn;
}

export function testDb(): Db {
  const { url, key } = connection();
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function resetDb(db: Db): Promise<void> {
  const g = await db.from('guesses').delete().not('car_id', 'is', null);
  if (g.error) throw g.error;
  const l = await db.from('late_guesses').delete().not('car_id', 'is', null);
  if (l.error) throw l.error;
  const c = await db.from('cars').delete().not('id', 'is', null);
  if (c.error) throw c.error;
}

/** Inserts one car per price at positions 1..n (mode left to the column default unless given). Returns car ids in position order. */
export async function seedDay(
  db: Db,
  date: string,
  prices: number[],
  opts: { status?: ('approved' | 'pulled')[]; mode?: 'regular' | 'zor' } = {},
): Promise<string[]> {
  const rows = prices.map((price, i) => ({
    status: opts.status?.[i] ?? 'approved',
    ...(opts.mode ? { mode: opts.mode } : {}),
    play_date: date,
    position: i + 1,
    title: `${opts.mode === 'zor' ? 'Zor' : 'Test'} Araç ${i + 1}`,
    city: 'İstanbul',
    district: 'Kadıköy',
    listed_on: date,
    specs: { year: 2018, km: 100000, fuel: 'Benzin', gearbox: 'Manuel', color: 'Beyaz', bodyType: 'Sedan',
      enginePower: '100 HP', drivetrain: 'Önden Çekiş', paintedParts: [], changedParts: [], damageRecordTL: null, sellerType: 'Sahibinden' },
    description: `Açıklama ${i + 1}`,
    photos: [{ path: `test/car${i + 1}.webp`, width: 1280, height: 960 }],
    price,
  }));
  const { data, error } = await db.from('cars').insert(rows).select('id, position');
  if (error) throw error;
  return data!.sort((a, b) => a.position - b.position).map((r) => r.id as string);
}
