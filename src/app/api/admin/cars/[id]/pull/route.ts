import { createAdminClient } from '@/lib/supabase/admin';
import { asResponse, requireAdminSession } from '@/lib/supabase/auth';
import { pullCar } from '@/server/admin/cars';
import { isUuid, readJson } from '@/server/admin/http';
import { refreshMosaicLater } from '@/server/mosaic/refresh';

export const maxDuration = 60;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    await requireAdminSession(req);
  } catch (e) {
    return asResponse(e);
  }
  const { id } = await ctx.params;
  if (!isUuid(id)) return Response.json({ error: 'not_found' }, { status: 404 });
  const parsed = await readJson(req);
  if ('response' in parsed) return parsed.response;
  try {
    await pullCar(createAdminClient(), id);
    refreshMosaicLater(id);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof Error && e.message.includes('not approved')) return Response.json({ error: 'not_approved' }, { status: 409 });
    console.error('pull car failed', e);
    return Response.json({ error: 'pull_failed' }, { status: 500 });
  }
}
