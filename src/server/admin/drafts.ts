import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import type { Db } from '@/lib/supabase/admin';
import { extractListing, htmlToText, type ExtractResult } from '@/server/admin/extract';
import { detectSensitiveRegions, processPhoto } from '@/server/admin/photos';
import type { CarSpecs } from '@/lib/types';

export const MAX_PHOTOS = 20;
const CONCURRENCY = 4;
const HARD_STOP_GRACE_MS = 5_000;
const MIN_DETECT_BUDGET_MS = 3_000;
/** Shape produced by the sign route: `YYYY-MM-DD/<uuid>-<safe name>`. */
const UPLOAD_PATH = /^\d{4}-\d{2}-\d{2}\/[0-9a-f-]{36}-[A-Za-z0-9._-]+$/;

export class DraftInputError extends Error {
  constructor(public code: string) {
    super(code);
    this.name = 'DraftInputError';
  }
}

export const isUploadPath = (v: unknown): v is string => typeof v === 'string' && UPLOAD_PATH.test(v) && !v.includes('..');

const EMPTY_SPECS: CarSpecs = {
  year: null, km: null, fuel: null, gearbox: null, color: null, bodyType: null, enginePower: null,
  drivetrain: null, paintedParts: [], changedParts: [], damageRecordTL: null, sellerType: null,
};

/** Runs `fn` over `items` with at most `limit` in flight; results keep input order. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

type Stored = { path: string; width: number; height: number };

export async function createDraftFromUploads(
  db: Db,
  ai: Anthropic,
  input: { htmlPath: string | null; photoPaths: string[]; deadlineMs?: number },
): Promise<{ carId: string }> {
  const { htmlPath, photoPaths } = input;
  if (htmlPath !== null && !isUploadPath(htmlPath)) throw new DraftInputError('invalid_html_path');
  if (!Array.isArray(photoPaths)) throw new DraftInputError('invalid_photo_paths');
  if (photoPaths.length > MAX_PHOTOS) throw new DraftInputError('too_many_photos');
  if (!photoPaths.every(isUploadPath)) throw new DraftInputError('invalid_photo_path');
  const photos = [...new Set(photoPaths)];

  if (!htmlPath && photos.length === 0) throw new DraftInputError('empty_draft');
  const { deadlineMs } = input;

  // Text extraction runs alongside the photo pipeline.
  const textTask = (async (): Promise<{ text: ExtractResult | null; w: string[] }> => {
    if (!htmlPath) return { text: null, w: [] };
    try {
      const dl = await db.storage.from('uploads').download(htmlPath);
      if (dl.error || !dl.data) throw new Error('download');
      const text = await extractListing(ai, htmlToText(await dl.data.text()));
      return { text, w: text.warnings.map((w) => `text:${w}`) };
    } catch {
      return { text: null, w: ['html_failed'] };
    }
  })();

  const results = await mapLimit(photos, CONCURRENCY, async (path, i) => {
    const w: string[] = [];
    if (deadlineMs !== undefined && Date.now() >= deadlineMs) {
      return { photo: null, w: [`photo_skipped_timeout:${i}`] };
    }
    try {
      const dl = await db.storage.from('uploads').download(path);
      if (dl.error || !dl.data) throw new Error('download');
      const original = Buffer.from(await dl.data.arrayBuffer());
      // Bound the vision call by what is left of the request budget (hard stop = deadline + 5 s).
      let timeoutMs: number | undefined;
      if (deadlineMs !== undefined) {
        const remaining = deadlineMs + HARD_STOP_GRACE_MS - Date.now();
        if (remaining < MIN_DETECT_BUDGET_MS) return { photo: null, w: [`photo_skipped_timeout:${i}`] };
        timeoutMs = Math.min(15_000, remaining - 2_000);
      }
      // detectSensitiveRegions never throws: a timeout/failure comes back as `detect_failed` with no boxes. We
      // deliberately KEEP such a photo with the `detect_failed:<i>` warning; the owner reviews every photo before
      // approval and the review page shows the warning, so they can blur it by hand.
      const det = await detectSensitiveRegions(ai, original, timeoutMs === undefined ? undefined : { timeoutMs });
      if (det.warning) w.push(`${det.warning}:${i}`);
      if (det.drop) return { photo: null, w: [...w, `photo_dropped:${i}`] };
      const out = await processPhoto(original, det.boxes);
      const name = `${crypto.randomUUID()}.webp`;
      const up = await db.storage.from('photos').upload(name, out.data, { contentType: 'image/webp', cacheControl: '31536000' });
      if (up.error) throw new Error('upload');
      return { photo: { path: name, width: out.width, height: out.height } as Stored, w };
    } catch {
      return { photo: null, w: [...w, `photo_failed:${i}`] };
    }
  });
  const { text, w: textWarnings } = await textTask;
  const stored = results.flatMap((r) => (r.photo ? [r.photo] : []));
  const warnings = [...textWarnings, ...results.flatMap((r) => r.w)];

  const { data, error } = await db
    .from('cars')
    .insert({
      status: 'draft',
      title: text?.title ?? '',
      city: text?.city ?? null,
      district: text?.district ?? null,
      listed_on: text?.listedOn ?? null,
      specs: text?.specs ?? EMPTY_SPECS,
      description: text?.description ?? '',
      photos: stored,
      source_paths: [...(htmlPath ? [htmlPath] : []), ...photos],
      ai_warnings: warnings,
    })
    .select('id')
    .single();
  if (error || !data) {
    if (stored.length) await db.storage.from('photos').remove(stored.map((p) => p.path));
    throw new Error(`createDraftFromUploads: insert failed: ${error?.message ?? 'no row'}`);
  }
  return { carId: data.id as string };
}
