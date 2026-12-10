import { createAdminClient } from '@/lib/supabase/admin';
import { asResponse, requireAdminSession } from '@/lib/supabase/auth';
import { isUuid, readJson } from '@/server/admin/http';
import { blurStoredPhoto } from '@/server/admin/photos';
import { refreshMosaicLater } from '@/server/mosaic/refresh';

export const maxDuration = 60;

const bad = (error: string, status = 400) => Response.json({ error }, { status });
const unit = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }): Promise<Response> {
  try {
    await requireAdminSession(req);
  } catch (e) {
    return asResponse(e);
  }
  const { id } = await ctx.params;
  if (!isUuid(id)) return bad('not_found', 404);
  const parsed = await readJson(req);
  if ('response' in parsed) return parsed.response;
  const b = parsed.body as { index?: unknown; box?: { x?: unknown; y?: unknown; w?: unknown; h?: unknown } } | null;
  const box = b?.box;
  if (!b || !Number.isInteger(b.index) || !box || !unit(box.x) || !unit(box.y) || !unit(box.w) || !unit(box.h)) return bad('invalid_body');
  try {
    await blurStoredPhoto(createAdminClient(), id, b.index as number, { x: box.x, y: box.y, w: box.w, h: box.h });
    refreshMosaicLater(id);
    return Response.json({ ok: true });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    if (msg.includes('changed concurrently')) return bad('conflict', 409);
    if (msg.includes('not found')) return bad('not_found', 404);
    if (msg.includes('out of range') || msg.includes('no pixels')) return bad('invalid_body', 422);
    console.error('blur photo failed', e);
    return bad('blur_failed', 500);
  }
}
