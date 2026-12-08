import type Anthropic from '@anthropic-ai/sdk';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDb, seedDay, testDb } from '../helpers/db';
import { blurStoredPhoto, detectSensitiveRegions, processPhoto } from '@/server/admin/photos';

function noisy(width: number, height: number) {
  const raw = Buffer.alloc(width * height * 3);
  for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24;
  return sharp(raw, { raw: { width, height, channels: 3 } });
}

function checkerboard(width: number, height: number, cell = 4) {
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 ? 255 : 0;
      raw.fill(v, (y * width + x) * 3, (y * width + x) * 3 + 3);
    }
  }
  return sharp(raw, { raw: { width, height, channels: 3 } });
}

async function variance(img: Buffer, left: number, top: number, width: number, height: number) {
  const { data } = await sharp(img).extract({ left, top, width, height }).greyscale().raw().toBuffer({ resolveWithObject: true });
  const mean = data.reduce((a, b) => a + b, 0) / data.length;
  return data.reduce((a, b) => a + (b - mean) ** 2, 0) / data.length;
}

describe('processPhoto', () => {
  it('resizes a 3000x2000 JPEG to 1280 wide WebP under 250 KB', async () => {
    const input = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#3a6ea5' } }).jpeg().toBuffer();
    const out = await processPhoto(input, []);
    expect(out.width).toBe(1280);
    expect(out.height).toBe(853);
    expect(out.data.subarray(0, 4).toString()).toBe('RIFF');
    expect(out.data.subarray(8, 12).toString()).toBe('WEBP');
    expect(out.data.length).toBeLessThan(250_000);
    const meta = await sharp(out.data).metadata();
    expect([meta.format, meta.width, meta.height]).toEqual(['webp', 1280, 853]);
  });

  it('does not enlarge small images', async () => {
    const input = await sharp({ create: { width: 400, height: 300, channels: 3, background: '#fff' } }).png().toBuffer();
    const out = await processPhoto(input, []);
    expect([out.width, out.height]).toEqual([400, 300]);
  });

  it('accepts AVIF input', async () => {
    const input = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#a33' } }).avif().toBuffer();
    const out = await processPhoto(input, []);
    expect(out.width).toBe(800);
    expect(out.data.subarray(8, 12).toString()).toBe('WEBP');
  });

  it('applies EXIF rotation', async () => {
    const input = await sharp({ create: { width: 600, height: 400, channels: 3, background: '#555' } }).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    const out = await processPhoto(input, []);
    expect([out.width, out.height]).toEqual([400, 600]);
  });

  it('blurs a box region but leaves a far corner alone', async () => {
    const input = await checkerboard(400, 400).png().toBuffer();
    const before = await processPhoto(input, []);
    const out = await processPhoto(input, [{ x: 0.25, y: 0.25, w: 0.4, h: 0.4 }]);
    expect(out.width).toBe(400);
    const centreBefore = await variance(before.data, 120, 120, 100, 100);
    const centreAfter = await variance(out.data, 120, 120, 100, 100);
    expect(centreAfter).toBeLessThan(centreBefore / 10);
    const cornerBefore = await variance(before.data, 340, 340, 50, 50);
    const cornerAfter = await variance(out.data, 340, 340, 50, 50);
    expect(cornerAfter).toBeCloseTo(cornerBefore, 0);
  });

  it('expands the box by 10 percent', async () => {
    const input = await checkerboard(400, 400).png().toBuffer();
    const before = await processPhoto(input, []);
    // box 100..300 px; expanded to 80..320 px. Strip at 82..98 is inside only when expanded.
    const out = await processPhoto(input, [{ x: 0.25, y: 0.25, w: 0.5, h: 0.5 }]);
    const stripBefore = await variance(before.data, 84, 150, 12, 100);
    const stripAfter = await variance(out.data, 84, 150, 12, 100);
    expect(stripAfter).toBeLessThan(stripBefore / 2);
  });

  it('blurs several boxes on a 1280 px AVIF input to a single WebP, quickly', async () => {
    const input = await noisy(2560, 1600).avif({ quality: 80, effort: 0 }).toBuffer();
    const t0 = Date.now();
    const out = await processPhoto(input, [
      { x: 0, y: 0, w: 0.2, h: 0.2 },
      { x: 0.5, y: 0.5, w: 0.2, h: 0.2 },
      { x: 0.8, y: 0.1, w: 0.1, h: 0.1 },
    ]);
    expect(Date.now() - t0).toBeLessThan(10_000);
    expect(out.data.subarray(8, 12).toString()).toBe('WEBP');
    expect((await sharp(out.data).metadata()).format).toBe('webp');
    const untouched = await variance(out.data, 300, 500, 150, 100);
    expect(await variance(out.data, 20, 20, 150, 100)).toBeLessThan(untouched / 10);
    expect(await variance(out.data, 680, 420, 150, 100)).toBeLessThan(untouched / 10);
  });

  it('clamps boxes at the edges and skips degenerate ones', async () => {
    const input = await checkerboard(200, 100).png().toBuffer();
    const out = await processPhoto(input, [
      { x: 0.9, y: 0.9, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0, h: 0 },
      { x: -1, y: -1, w: 0.1, h: 0.1 },
    ]);
    expect([out.width, out.height]).toEqual([200, 100]);
  });

  it('keeps blur boxes aligned after resize', async () => {
    const input = await noisy(2560, 1600).png().toBuffer();
    const out = await processPhoto(input, [{ x: 0, y: 0, w: 0.2, h: 0.2 }]);
    expect(out.width).toBe(1280);
    const blurred = await variance(out.data, 20, 20, 150, 100);
    const untouched = await variance(out.data, 600, 600, 150, 100);
    expect(blurred).toBeLessThan(untouched / 10);
  });
});

function client(impl: () => unknown) {
  const create = vi.fn(async (arg: unknown) => {
    void arg;
    return impl();
  });
  return { ai: { messages: { create } } as unknown as Anthropic, create };
}
const reply = (input: unknown) => ({ content: [{ type: 'tool_use', id: 't', name: 'report_regions', input }] });

describe('detectSensitiveRegions', () => {
  let image: Buffer;
  beforeAll(async () => {
    image = await sharp({ create: { width: 2000, height: 1500, channels: 3, background: '#888' } }).avif().toBuffer();
  });

  it('returns valid boxes and sends a forced-tool JPEG request', async () => {
    const { ai, create } = client(() => reply({ boxes: [{ x: 0.25, y: 0.5, w: 0.5, h: 0.25, kind: 'plate' }], drop: false }));
    const r = await detectSensitiveRegions(ai, image);
    expect(r).toEqual({ boxes: [{ x: 0.25, y: 0.5, w: 0.5, h: 0.25 }], drop: false });
    const arg = create.mock.calls[0][0] as unknown as {
      model: string; tool_choice: unknown; messages: { content: { type: string; source?: { media_type: string; data: string } }[] }[];
    };
    expect(arg.model).toBe('claude-haiku-5-5');
    expect(arg.tool_choice).toEqual({ type: 'tool', name: 'report_regions' });
    const img = arg.messages[0].content.find((b) => b.type === 'image')!;
    expect(img.source!.media_type).toBe('image/jpeg');
    const sent = await sharp(Buffer.from(img.source!.data, 'base64')).metadata();
    expect(sent.format).toBe('jpeg');
    expect(Math.max(sent.width!, sent.height!)).toBeLessThanOrEqual(1024);
  });

  it('asks for the listing-number tag and tells the model to leave the site watermark alone', async () => {
    const { ai, create } = client(() => reply({ boxes: [], drop: false }));
    await detectSensitiveRegions(ai, image);
    const arg = create.mock.calls[0][0] as unknown as {
      system: string;
      tools: { input_schema: { properties: { boxes: { items: { properties: { kind: { enum: string[] } } } } } } }[];
    };
    expect(arg.system).toContain('ilan numarası');
    expect(arg.system).toContain('filigran');
    expect(arg.tools[0].input_schema.properties.boxes.items.properties.kind.enum).toContain('listing_id');
  });

  it('pads listing-number boxes by half their size on every side (the model draws them too tight)', async () => {
    const { ai } = client(() => reply({
      boxes: [
        { x: 0.1, y: 0.1, w: 0.2, h: 0.04, kind: 'listing_id' },
        { x: 0.5, y: 0.5, w: 0.2, h: 0.1, kind: 'plate' },
      ],
      drop: false,
    }));
    const r = await detectSensitiveRegions(ai, image);
    expect(r.boxes).toHaveLength(2);
    const [id, plate] = r.boxes;
    expect(id.x).toBeCloseTo(0);
    expect(id.y).toBeCloseTo(0.08);
    expect(id.w).toBeCloseTo(0.4);
    expect(id.h).toBeCloseTo(0.08);
    expect(plate.x).toBeCloseTo(0.5);
    expect(plate.y).toBeCloseTo(0.5);
    expect(plate.w).toBeCloseTo(0.2);
    expect(plate.h).toBeCloseTo(0.1);
  });

  it('clamps out-of-range boxes into 0..1 and drops empty ones', async () => {
    const { ai } = client(() =>
      reply({ boxes: [{ x: -0.2, y: 0.9, w: 0.5, h: 0.5 }, { x: 0.5, y: 0.5, w: 0, h: 0.2 }, { x: 2, y: 2, w: 1, h: 1 }], drop: true }),
    );
    const r = await detectSensitiveRegions(ai, image);
    expect(r.drop).toBe(true);
    expect(r.warning).toBeUndefined();
    expect(r.boxes).toHaveLength(1);
    const b = r.boxes[0];
    expect(b.x).toBe(0);
    expect(b.y).toBeCloseTo(0.9);
    expect(b.x + b.w).toBeLessThanOrEqual(1);
    expect(b.y + b.h).toBeLessThanOrEqual(1);
    expect(b.w).toBeCloseTo(0.3);
    expect(b.h).toBeCloseTo(0.1);
  });

  it('reports detect_failed for garbage output', async () => {
    for (const bad of [reply('nope'), reply({ boxes: 'x', drop: false }), reply({ boxes: [{ x: 'a', y: 0, w: 1, h: 1 }], drop: false }), reply({ boxes: [] }), { content: [] }]) {
      const { ai } = client(() => bad);
      expect(await detectSensitiveRegions(ai, image)).toEqual({ boxes: [], drop: false, warning: 'detect_failed' });
    }
  });

  it('reports detect_failed when the client throws or the image is unreadable', async () => {
    const { ai } = client(() => {
      throw new Error('boom');
    });
    expect(await detectSensitiveRegions(ai, image)).toEqual({ boxes: [], drop: false, warning: 'detect_failed' });
    const ok = client(() => reply({ boxes: [], drop: false }));
    expect(await detectSensitiveRegions(ok.ai, Buffer.from('not an image'))).toEqual({ boxes: [], drop: false, warning: 'detect_failed' });
    expect(ok.create).not.toHaveBeenCalled();
  });
});

describe('blurStoredPhoto', () => {
  const db = testDb();
  let carId: string;
  let oldPath: string;
  beforeAll(async () => {
    await resetDb(db);
  });
  beforeEach(async () => {
    await resetDb(db);
    [carId] = await seedDay(db, '2026-12-08', [100000]);
    oldPath = `test-${crypto.randomUUID()}.webp`;
    const data = await checkerboard(300, 200).webp().toBuffer();
    const up = await db.storage.from('photos').upload(oldPath, data, { contentType: 'image/webp' });
    if (up.error) throw up.error;
    const upd = await db.from('cars').update({ photos: [{ path: oldPath, width: 300, height: 200 }] }).eq('id', carId);
    if (upd.error) throw upd.error;
  });
  afterAll(async () => {
    await resetDb(db);
  });

  it('replaces the photo with a blurred copy under a new name and deletes the old file', async () => {
    await blurStoredPhoto(db, carId, 0, { x: 0.2, y: 0.2, w: 0.4, h: 0.4 });
    const { data: car } = await db.from('cars').select('photos').eq('id', carId).single();
    const photos = car!.photos as { path: string; width: number; height: number }[];
    expect(photos).toHaveLength(1);
    expect(photos[0].path).not.toBe(oldPath);
    expect(photos[0].path).toMatch(/^[0-9a-f-]{36}\.webp$/);
    expect([photos[0].width, photos[0].height]).toEqual([300, 200]);
    const neu = await db.storage.from('photos').download(photos[0].path);
    expect(neu.error).toBeNull();
    const res = await fetch(db.storage.from('photos').getPublicUrl(photos[0].path).data.publicUrl);
    expect(res.headers.get('cache-control')).toContain('max-age=31536000');
    const old = await db.storage.from('photos').download(oldPath);
    expect(old.error).not.toBeNull();
    await db.storage.from('photos').remove([photos[0].path]);
  });

  it('throws and changes nothing when the photos changed between read and write', async () => {
    const other = { path: `other-${crypto.randomUUID()}.webp`, width: 10, height: 10 };
    const realFrom = db.storage.from.bind(db.storage);
    const spy = vi.spyOn(db.storage, 'from').mockImplementation((bucket: string) => {
      const b = realFrom(bucket);
      const realDownload = b.download.bind(b);
      b.download = (async (p: string) => {
        const r = await realDownload(p);
        await db.from('cars').update({ photos: [{ path: oldPath, width: 300, height: 200 }, other] }).eq('id', carId);
        return r;
      }) as typeof b.download;
      return b;
    });
    await expect(blurStoredPhoto(db, carId, 0, { x: 0.2, y: 0.2, w: 0.4, h: 0.4 })).rejects.toThrow(/concurrently/);
    spy.mockRestore();
    const { data: car } = await db.from('cars').select('photos').eq('id', carId).single();
    expect((car!.photos as { path: string }[]).map((p) => p.path)).toEqual([oldPath, other.path]);
    expect((await db.storage.from('photos').download(oldPath)).error).toBeNull();
    const list = await db.storage.from('photos').list('', { limit: 100 });
    expect(list.data!.filter((f) => /^[0-9a-f-]{36}\.webp$/.test(f.name))).toHaveLength(0);
    await db.storage.from('photos').remove([oldPath]);
  });

  it('throws when the box covers no pixels and keeps the old file', async () => {
    await expect(blurStoredPhoto(db, carId, 0, { x: 0.5, y: 0.5, w: 0, h: 0 })).rejects.toThrow(/no pixels/);
    expect((await db.storage.from('photos').download(oldPath)).error).toBeNull();
    await db.storage.from('photos').remove([oldPath]);
  });

  it('throws for an index out of range and a missing car, changing nothing', async () => {
    await expect(blurStoredPhoto(db, carId, 3, { x: 0, y: 0, w: 0.5, h: 0.5 })).rejects.toThrow(/index/i);
    await expect(blurStoredPhoto(db, crypto.randomUUID(), 0, { x: 0, y: 0, w: 0.5, h: 0.5 })).rejects.toThrow(/car/i);
    const { data: car } = await db.from('cars').select('photos').eq('id', carId).single();
    expect((car!.photos as { path: string }[])[0].path).toBe(oldPath);
    await db.storage.from('photos').remove([oldPath]);
  });
});

describe('detectSensitiveRegions per-request options', () => {
  it('passes timeout and maxRetries 0 only when timeoutMs is given', async () => {
    const create = vi.fn().mockResolvedValue({ content: [{ type: 'tool_use', name: 'report_regions', input: { boxes: [], drop: false } }] });
    const ai = { messages: { create } } as unknown as Anthropic;
    const img = await sharp({ create: { width: 100, height: 100, channels: 3, background: '#fff' } }).jpeg().toBuffer();
    await detectSensitiveRegions(ai, img);
    expect(create.mock.calls[0]).toHaveLength(1);
    await detectSensitiveRegions(ai, img, { timeoutMs: 7_000 });
    expect(create.mock.calls[1][1]).toEqual({ timeout: 7_000, maxRetries: 0 });
  });
});
