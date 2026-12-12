import { createAdminClient } from '@/lib/supabase/admin';
import { asResponse, requireAdminSession } from '@/lib/supabase/auth';
import { deleteDraft, updateCar, type CarPatch, type UpdateError } from '@/server/admin/cars';
import { isUuid, readJson } from '@/server/admin/http';
import { refreshMosaicLater } from '@/server/mosaic/refresh';

const STATUS: Record<UpdateError, number> = {
  not_found: 404, price_locked: 409, slot_locked: 409, slot_taken: 409, conflict: 409, no_slot: 422,
  invalid_photos: 422, invalid_price: 422, invalid_date: 422, invalid_position: 422, invalid_field: 422, invalid_mode: 422,
};
const KEYS = ['title', 'city', 'district', 'listedOn', 'specs', 'description', 'price', 'photos', 'playDate', 'position', 'mode'];

export const maxDuration = 60;

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    await requireAdminSession(req);
  } catch (e) {
    return asResponse(e);
  }
  const { id } = await ctx.params;
  if (!isUuid(id)) return Response.json({ error: 'not_found' }, { status: 404 });
  const parsed = await readJson(req);
  if ('response' in parsed) return parsed.response;
  const b = parsed.body;
  if (typeof b !== 'object' || b === null || Array.isArray(b)) return Response.json({ error: 'invalid_body' }, { status: 400 });
  // Only known keys reach updateCar (status, source_paths, ai_warnings are never client-writable).
  const patch = Object.fromEntries(Object.entries(b).filter(([k]) => KEYS.includes(k))) as CarPatch;
  try {
    const r = await updateCar(createAdminClient(), id, patch);
    if (r.ok) refreshMosaicLater(id);
    return r.ok ? Response.json({ ok: true }) : Response.json({ error: r.error, ...(r.blocker ? { blocker: r.blocker } : {}) }, { status: STATUS[r.error] });
  } catch (e) {
    console.error('update car failed', e);
    return Response.json({ error: 'update_failed' }, { status: 500 });
  }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    await requireAdminSession(req);
  } catch (e) {
    return asResponse(e);
  }
  const { id } = await ctx.params;
  if (!isUuid(id)) return Response.json({ error: 'not_found' }, { status: 404 });
  // No body is needed, but the JSON content-type is still required like on every other mutation route.
  const parsed = await readJson(req);
  if ('response' in parsed) return parsed.response;
  try {
    const r = await deleteDraft(createAdminClient(), id);
    if (r.ok) return Response.json({ ok: true });
    return Response.json({ error: r.error }, { status: r.error === 'not_found' ? 404 : 409 });
  } catch (e) {
    console.error('delete draft failed', e);
    return Response.json({ error: 'delete_failed' }, { status: 500 });
  }
}
