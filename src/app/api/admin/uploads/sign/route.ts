import { createAdminClient } from '@/lib/supabase/admin';
import { asResponse, requireAdmin } from '@/lib/supabase/auth';
import { istanbulDate } from '@/lib/day';
import { ALLOWED_UPLOAD_TYPES } from '@/lib/uploadTypes';

const MAX_FILES = 25;
const ALLOWED = new Set<string>(ALLOWED_UPLOAD_TYPES);

function safeName(name: string): string {
  const s = name.replace(/[^A-Za-z0-9._-]/g, '_').replace(/\.{2,}/g, '.').slice(0, 60);
  return s || 'file';
}

const bad = (error: string) => Response.json({ error }, { status: 400 });

export async function POST(req: Request): Promise<Response> {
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
  const files = (body as { files?: unknown } | null)?.files;
  if (!Array.isArray(files) || files.length === 0) return bad('invalid_files');
  if (files.length > MAX_FILES) return bad('too_many_files');
  for (const f of files) {
    if (typeof f?.name !== 'string' || typeof f?.type !== 'string') return bad('invalid_files');
    if (!ALLOWED.has(f.type)) return bad('unsupported_type');
  }

  const db = createAdminClient();
  const day = istanbulDate();
  try {
    const uploads = await Promise.all(
      (files as { name: string }[]).map(async (f) => {
        const path = `${day}/${crypto.randomUUID()}-${safeName(f.name)}`;
        const { data, error } = await db.storage.from('uploads').createSignedUploadUrl(path);
        if (error || !data) throw new Error(error?.message ?? 'sign failed');
        return { path, token: data.token, signedUrl: data.signedUrl };
      }),
    );
    return Response.json({ uploads });
  } catch {
    return Response.json({ error: 'sign_failed' }, { status: 500 });
  }
}
