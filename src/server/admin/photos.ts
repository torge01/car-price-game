import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import sharp, { type OverlayOptions } from 'sharp';
import type { Db } from '@/lib/supabase/admin';
import type { Box } from '@/lib/types';

export const PHOTO_MODEL = 'claude-haiku-5-5';
const MAX_WIDTH = 1280;
const WEBP_QUALITY = 72;
const BLUR_SIGMA = 25;
const BOX_EXPAND = 0.1;
const DETECT_SIZE = 1024;

const DETECT_FAILED = { boxes: [] as Box[], drop: false, warning: 'detect_failed' };

const SYSTEM_PROMPT = `Sen ikinci el araç ilanı fotoğraflarını denetleyen bir yardımcısın. Her zaman report_regions aracını çağır.
- Görünen her plakayı (kind: "plate"), telefon numarasını ("phone") ve iletişim/reklam metnini (galeri adı, web adresi, isim, "ara" yazıları; "contact") kapsayan sıkı bir kutu bildir.
- Fotoğrafın bir köşesine basılmış ilan numarası etiketini (ör. "#1234567890", genelde sol üstte küçük yazı) her zaman kutula (kind: "listing_id"). Oyuncular bu numarayla ilanı ve fiyatı bulabilir.
- İlan sitesinin fotoğrafın ortasından çapraz geçen soluk, yarı saydam logosunu/filigranını (site adı) KUTULAMA: o bir iletişim metni değildir ve bulanıklaştırılmaz.
- Kutu yalnızca gerçekten görünen bir plaka ya da yazının üstüne konur; araç gövdesine, koltuğa ya da boş alana kutu koyma.
- Kutular görüntüye göre normalize edilir: x, y sol üst köşe, w, h genişlik ve yükseklik; hepsi 0 ile 1 arasında.
- Fotoğraf çoğunlukla yazıdan oluşuyorsa ya da bir ekran görüntüsüyse (ilan sayfası, mesajlaşma, belge) drop değerini true yap; aksi halde false.
- Bir şeyin plaka, telefon ya da ilan numarası olduğundan emin değilsen yine kutula; hiçbir şey yoksa boş liste döndür.`;

const REPORT_TOOL: Anthropic.Messages.Tool = {
  name: 'report_regions',
  description: 'Report sensitive regions found in the photo.',
  input_schema: {
    type: 'object',
    properties: {
      boxes: {
        type: 'array',
        description: 'Regions to blur, normalized 0..1 relative to the image',
        items: {
          type: 'object',
          properties: {
            x: { type: 'number', description: 'Left edge, 0..1' },
            y: { type: 'number', description: 'Top edge, 0..1' },
            w: { type: 'number', description: 'Width, 0..1' },
            h: { type: 'number', description: 'Height, 0..1' },
            kind: { type: 'string', enum: ['plate', 'phone', 'contact', 'listing_id'] },
          },
          required: ['x', 'y', 'w', 'h'],
        },
      },
      drop: { type: 'boolean', description: 'True when the image is mostly text or a screenshot' },
    },
    required: ['boxes', 'drop'],
  },
};

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Share of a listing-number box's own size added on every side: in real photos the model's box cut off the last digits. */
const LISTING_ID_PAD = 0.5;

/** Widen a `listing_id` box before clamping; any other box (or a malformed one) passes through unchanged. */
function padListingId(raw: unknown): unknown {
  if (typeof raw !== 'object' || raw === null) return raw;
  const o = raw as Record<string, unknown>;
  if (o.kind !== 'listing_id' || !finite(o.x) || !finite(o.y) || !finite(o.w) || !finite(o.h)) return raw;
  const px = o.w * LISTING_ID_PAD;
  const py = o.h * LISTING_ID_PAD;
  return { ...o, x: o.x - px, y: o.y - py, w: o.w + 2 * px, h: o.h + 2 * py };
}

/** Clamp a model-supplied box into the unit square; null when invalid or empty. */
function clampBox(raw: unknown): Box | null | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const o = raw as Record<string, unknown>;
  if (!finite(o.x) || !finite(o.y) || !finite(o.w) || !finite(o.h)) return undefined;
  const x0 = Math.min(1, Math.max(0, o.x));
  const y0 = Math.min(1, Math.max(0, o.y));
  const x1 = Math.min(1, Math.max(0, o.x + o.w));
  const y1 = Math.min(1, Math.max(0, o.y + o.h));
  if (x1 - x0 <= 0 || y1 - y0 <= 0) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** One forced-tool call on a <=1024 px JPEG copy; never throws. */
export async function detectSensitiveRegions(
  ai: Anthropic,
  image: Buffer,
  opts?: { timeoutMs?: number },
): Promise<{ boxes: Box[]; drop: boolean; warning?: string }> {
  let jpeg: Buffer;
  try {
    jpeg = await sharp(image)
      .rotate()
      .flatten({ background: '#ffffff' })
      .resize({ width: DETECT_SIZE, height: DETECT_SIZE, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80 })
      .toBuffer();
  } catch {
    return { ...DETECT_FAILED };
  }
  let response: Anthropic.Messages.Message;
  try {
    const params: Anthropic.Messages.MessageCreateParamsNonStreaming = {
      model: PHOTO_MODEL,
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      tools: [REPORT_TOOL],
      tool_choice: { type: 'tool', name: 'report_regions' },
      messages: [
        {
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpeg.toString('base64') } },
            { type: 'text', text: 'Bu fotoğraftaki plaka, ilan numarası, telefon ve iletişim metinlerini bildir.' },
          ],
        },
      ],
    };
    // A per-request budget disables the client's retries so the call cannot outlive it.
    response = await (opts?.timeoutMs === undefined
      ? ai.messages.create(params)
      : ai.messages.create(params, { timeout: opts.timeoutMs, maxRetries: 0 }));
  } catch {
    return { ...DETECT_FAILED };
  }
  const block = response.content?.find(
    (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'report_regions',
  );
  const input = block?.input;
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return { ...DETECT_FAILED };
  const o = input as Record<string, unknown>;
  if (!Array.isArray(o.boxes) || typeof o.drop !== 'boolean') return { ...DETECT_FAILED };
  const boxes: Box[] = [];
  for (const raw of o.boxes) {
    const b = clampBox(padListingId(raw));
    if (b === undefined) return { ...DETECT_FAILED };
    if (b) boxes.push(b);
  }
  return { boxes, drop: o.drop };
}

/** Box (relative) -> pixel rect expanded by 10 %, clamped; null when under 1 px. */
function pixelRect(box: Box, width: number, height: number) {
  if (![box.x, box.y, box.w, box.h].every(Number.isFinite)) return null;
  const w = box.w * width;
  const h = box.h * height;
  const left = Math.max(0, Math.floor(box.x * width - w * BOX_EXPAND));
  const top = Math.max(0, Math.floor(box.y * height - h * BOX_EXPAND));
  const right = Math.min(width, Math.ceil((box.x + box.w) * width + w * BOX_EXPAND));
  const bottom = Math.min(height, Math.ceil((box.y + box.h) * height + h * BOX_EXPAND));
  if (right - left < 1 || bottom - top < 1) return null;
  return { left, top, width: right - left, height: bottom - top };
}

/** Decode (JPEG/PNG/WebP/AVIF), rotate per EXIF, cap at 1280 px wide, blur boxes, encode WebP. */
export async function processPhoto(
  input: Buffer,
  boxes: Box[],
): Promise<{ data: Buffer; width: number; height: number }> {
  // Decode + resize once to raw pixels; blur and composite on raw buffers; encode WebP once.
  const resized = await sharp(input)
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = resized.info;
  const rawOpts = { raw: { width, height, channels } };
  const patches: OverlayOptions[] = [];
  for (const box of boxes) {
    const rect = pixelRect(box, width, height);
    if (!rect) continue;
    const patch = await sharp(resized.data, rawOpts)
      .extract(rect)
      .blur(BLUR_SIGMA)
      .raw()
      .toBuffer({ resolveWithObject: true });
    patches.push({
      input: patch.data,
      raw: { width: patch.info.width, height: patch.info.height, channels: patch.info.channels },
      left: rect.left,
      top: rect.top,
    });
  }
  let pipeline = sharp(resized.data, rawOpts);
  if (patches.length) pipeline = pipeline.composite(patches);
  const data = await pipeline.webp({ quality: WEBP_QUALITY }).toBuffer();
  return { data, width, height };
}

type StoredPhoto = { path: string; width: number; height: number };

/** Blur one more box on a stored photo; swaps the file and DB entry, then deletes the old file. */
export async function blurStoredPhoto(db: Db, carId: string, index: number, box: Box): Promise<void> {
  const car = await db.from('cars').select('photos').eq('id', carId).maybeSingle();
  if (car.error) throw new Error(`blurStoredPhoto: could not load car: ${car.error.message}`);
  if (!car.data) throw new Error(`blurStoredPhoto: car ${carId} not found`);
  const photos = Array.isArray(car.data.photos) ? (car.data.photos as StoredPhoto[]) : [];
  if (!Number.isInteger(index) || index < 0 || index >= photos.length) {
    throw new Error(`blurStoredPhoto: photo index ${index} out of range (0..${photos.length - 1})`);
  }
  const old = photos[index];

  const dl = await db.storage.from('photos').download(old.path);
  if (dl.error || !dl.data) {
    throw new Error(`blurStoredPhoto: download failed: ${dl.error?.message ?? 'no data'}`);
  }
  const out = await processPhoto(Buffer.from(await dl.data.arrayBuffer()), [box]);
  if (!pixelRect(box, out.width, out.height)) {
    throw new Error('blurStoredPhoto: box covers no pixels, nothing to blur');
  }

  const newPath = `${crypto.randomUUID()}.webp`;
  const up = await db.storage.from('photos').upload(newPath, out.data, { contentType: 'image/webp', cacheControl: '31536000' });
  if (up.error) throw new Error(`blurStoredPhoto: upload failed: ${up.error.message}`);

  const next = photos.map((p, i) => (i === index ? { path: newPath, width: out.width, height: out.height } : p));
  // Compare-and-swap: only update if the whole photos array is still what we read.
  const upd = await db.from('cars').update({ photos: next }).eq('id', carId).eq('photos', JSON.stringify(photos)).select('id');
  if (upd.error) {
    await db.storage.from('photos').remove([newPath]);
    throw new Error(`blurStoredPhoto: could not update car: ${upd.error.message}`);
  }
  if (!upd.data || upd.data.length === 0) {
    await db.storage.from('photos').remove([newPath]);
    throw new Error('blurStoredPhoto: photo changed concurrently, retry');
  }
  const rm = await db.storage.from('photos').remove([old.path]);
  if (rm.error) throw new Error(`blurStoredPhoto: could not delete old file: ${rm.error.message}`);
}
