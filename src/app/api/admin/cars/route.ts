import { createAdminClient } from '@/lib/supabase/admin';
import { asResponse, requireAdmin } from '@/lib/supabase/auth';
import { createAnthropic } from '@/server/admin/anthropic';
import { createDraftFromUploads, DraftInputError } from '@/server/admin/drafts';

export const maxDuration = 60;

const bad = (error: string) => Response.json({ error }, { status: 400 });

export async function POST(req: Request): Promise<Response> {
  const started = Date.now();
  try {
    await requireAdmin(req);
  } catch (e) {
    return asResponse(e);
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return bad('invalid_json');
  }
  const b = body as { htmlPath?: unknown; photoPaths?: unknown } | null;
  if (typeof b !== 'object' || b === null || !Array.isArray(b.photoPaths)) return bad('invalid_body');
  if (b.htmlPath !== null && typeof b.htmlPath !== 'string') return bad('invalid_body');
  try {
    const { carId } = await createDraftFromUploads(createAdminClient(), createAnthropic(), {
      htmlPath: b.htmlPath as string | null,
      photoPaths: b.photoPaths as string[],
      deadlineMs: started + 50_000,
    });
    return Response.json({ carId, reviewUrl: new URL(`/admin/cars/${carId}`, req.url).toString() });
  } catch (e) {
    if (e instanceof DraftInputError) return bad(e.code);
    console.error('create draft failed', e);
    return Response.json({ error: 'create_failed' }, { status: 500 });
  }
}
