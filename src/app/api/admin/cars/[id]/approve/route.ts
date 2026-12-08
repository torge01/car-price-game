import { createAdminClient } from '@/lib/supabase/admin';
import { asResponse, requireAdminSession } from '@/lib/supabase/auth';
import { approveCar } from '@/server/admin/cars';
import { isUuid, readJson } from '@/server/admin/http';

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    await requireAdminSession(req);
  } catch (e) {
    return asResponse(e);
  }
  const { id } = await ctx.params;
  if (!isUuid(id)) return Response.json({ errors: ['not_found'] }, { status: 404 });
  const parsed = await readJson(req);
  if ('response' in parsed) return parsed.response;
  try {
    const r = await approveCar(createAdminClient(), id);
    if (r.ok) return Response.json({ ok: true });
    return Response.json({ errors: r.errors }, { status: r.errors.includes('not_found') ? 404 : 422 });
  } catch (e) {
    console.error('approve car failed', e);
    return Response.json({ error: 'approve_failed' }, { status: 500 });
  }
}
