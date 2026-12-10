import { readFileSync } from 'node:fs';
import path from 'node:path';
import type Anthropic from '@anthropic-ai/sdk';
import { describe, expect, it, vi } from 'vitest';
import { extractListing, htmlToText } from '@/server/admin/extract';

const html = readFileSync(path.resolve(__dirname, '../fixtures/listing.html'), 'utf8');

const valid = {
  make: 'Renault', series: 'Megane', model: '1.5 dCi Icon',
  city: 'İstanbul', district: 'Kadıköy', listedOn: '2026-12-01',
  year: 2019, km: 98000, fuel: 'Dizel', gearbox: 'Otomatik', color: 'Gri',
  bodyType: 'Sedan', enginePower: '110 hp', drivetrain: 'Önden Çekiş',
  paintedParts: [], changedParts: ['Ön tampon'], damageRecordTL: null, sellerType: 'Sahibinden',
};

function fakeClient(impl: () => unknown) {
  const create = vi.fn(async (arg: unknown) => {
    void arg;
    return impl();
  });
  return { ai: { messages: { create } } as unknown as Anthropic, create };
}
const toolReply = (input: unknown) => ({ content: [{ type: 'tool_use', id: 't', name: 'save_listing', input }] });

describe('htmlToText', () => {
  const text = htmlToText(html);
  it('drops scripts, styles, noscript and the listing number line', () => {
    expect(text).not.toContain('SCRIPT-NOISE-TOKEN');
    expect(text).not.toContain('NOSCRIPT-NOISE-TOKEN');
    expect(text).not.toContain('.s-image');
    expect(text).not.toMatch(/İlan No/);
    expect(text).not.toContain('1111111111');
  });
  it('keeps specs, collapses whitespace, ignores similar listings', () => {
    expect(text).toContain('Marka Renault');
    expect(text).toContain('0532 123 45 67');
    expect(text).not.toMatch(/\s{2}/);
    expect(text).not.toContain('1.050.000');
  });
});

describe('extractListing', () => {
  it('turns an impossible listedOn date into null plus a warning', async () => {
    const { ai } = fakeClient(() => toolReply({ ...valid, listedOn: '2026-02-30' }));
    const r = await extractListing(ai, 'text');
    expect(r.listedOn).toBeNull();
    expect(r.warnings).toContain('invalid:listedOn');
  });

  it('maps a valid tool call and composes the title', async () => {
    const { ai, create } = fakeClient(() => toolReply(valid));
    const r = await extractListing(ai, 'text');
    expect(r.title).toBe('Renault Megane 1.5 dCi Icon');
    expect(r.city).toBe('İstanbul');
    expect(r.listedOn).toBe('2026-12-01');
    expect(r.specs.km).toBe(98000);
    expect(r.specs.changedParts).toEqual(['Ön tampon']);
    expect(r).not.toHaveProperty('description');
    expect(r.warnings).toEqual([]);
    const arg = create.mock.calls[0][0] as unknown as Record<string, unknown>;
    expect(arg.model).toBe('claude-haiku-5-5');
    expect(arg.tool_choice).toEqual({ type: 'tool', name: 'save_listing' });
    expect(JSON.stringify(arg.tools)).not.toMatch(/price/i);
  });

  it('handles no tool call', async () => {
    const { ai } = fakeClient(() => ({ content: [{ type: 'text', text: 'hi' }] }));
    const r = await extractListing(ai, 't');
    expect(r.title).toBe('');
    expect(r.specs.km).toBeNull();
    expect(r.warnings).toEqual(['no_tool_call']);
  });

  it('handles non-object input', async () => {
    const { ai } = fakeClient(() => toolReply('{not json'));
    const r = await extractListing(ai, 't');
    expect(r.title).toBe('');
    expect(r.warnings).toEqual(['invalid_tool_input']);
  });

  it('handles missing fields', async () => {
    const { ai } = fakeClient(() => toolReply({ make: 'Renault' }));
    const r = await extractListing(ai, 't');
    expect(r.title).toBe('Renault');
    expect(r.warnings).toEqual(['missing:series', 'missing:model']);
  });

  it('parses a string km and drops wrong types', async () => {
    const { ai } = fakeClient(() => toolReply({ ...valid, km: '98.000 km', year: 'abc', paintedParts: 'x', fuel: 5 }));
    const r = await extractListing(ai, 't');
    expect(r.specs.km).toBe(98000);
    expect(r.specs.year).toBeNull();
    expect(r.specs.paintedParts).toEqual([]);
    expect(r.specs.fuel).toBeNull();
    expect(r.warnings).toEqual(expect.arrayContaining(['invalid:fuel', 'invalid:year', 'invalid:paintedParts']));
  });

  it('reads the listing site\'s detail rows into the new fields and builds the title from Marka Seri Model', async () => {
    const { ai } = fakeClient(() => toolReply({
      make: 'Porsche', series: '911', model: 'Turbo', condition: 'İkinci El', engineSize: '3600 cc',
      warranty: 'Hayır', heavyDamage: false, plateOrigin: 'Türkiye (TR) Plakalı',
    }));
    const r = await extractListing(ai, 't');
    expect(r.title).toBe('Porsche 911 Turbo');
    expect(r.specs).toMatchObject({
      make: 'Porsche', series: '911', model: 'Turbo', condition: 'İkinci El', engineSize: '3600 cc',
      warranty: 'Hayır', heavyDamage: false, plateOrigin: 'Türkiye (TR) Plakalı',
    });
    expect(r.warnings).toEqual([]);
  });

  it('asks the AI for Menzil and Hızlı Şarj Süresi and keeps them', async () => {
    const { ai, create } = fakeClient(() => toolReply({ ...valid, fuel: 'Elektrik', range: ' 450 km ', fastChargeTime: '30 dk' }));
    const r = await extractListing(ai, 't');
    const tool = (create.mock.calls[0][0] as unknown as { tools: { input_schema: { properties: Record<string, unknown> } }[] }).tools[0];
    expect(Object.keys(tool.input_schema.properties)).toEqual(expect.arrayContaining(['range', 'fastChargeTime']));
    expect(r.specs).toMatchObject({ fuel: 'Elektrik', range: '450 km', fastChargeTime: '30 dk' });
  });

  it('reads ağır hasar given as text', async () => {
    const cases: [unknown, boolean | null][] = [
      ['Evet', true], ['Hayır', false], ['var', true], [' YOK ', false], [true, true], ['belki', null],
    ];
    for (const [given, want] of cases) {
      const { ai } = fakeClient(() => toolReply({ ...valid, heavyDamage: given }));
      const r = await extractListing(ai, 't');
      expect(r.specs.heavyDamage, String(given)).toBe(want);
      expect(r.warnings.includes('invalid:heavyDamage'), String(given)).toBe(want === null);
    }
  });

  it('builds the title from make and model when Seri is missing', async () => {
    const { ai } = fakeClient(() => toolReply({ ...valid, series: null }));
    const r = await extractListing(ai, 't');
    expect(r.title).toBe('Renault 1.5 dCi Icon');
    expect(r.warnings).toContain('missing:series');
  });

  it('asks the AI for the new rows and no longer for engine / trim', async () => {
    const { ai, create } = fakeClient(() => toolReply(valid));
    await extractListing(ai, 't');
    const tool = (create.mock.calls[0][0] as unknown as { tools: { input_schema: { properties: Record<string, unknown> } }[] }).tools[0];
    const keys = Object.keys(tool.input_schema.properties);
    expect(keys).toEqual(expect.arrayContaining(['series', 'condition', 'engineSize', 'warranty', 'heavyDamage', 'plateOrigin']));
    expect(keys).not.toContain('engine');
    expect(keys).not.toContain('trim');
  });

  it('does not ask the model for a description', async () => {
    const { ai, create } = fakeClient(() => toolReply(valid));
    await extractListing(ai, 't');
    const request = create.mock.calls[0][0] as unknown as { tools: { input_schema: { properties: Record<string, unknown> } }[] };
    expect(JSON.stringify(request)).not.toContain('description alanı');
    expect(Object.keys(request.tools[0].input_schema.properties)).not.toContain('description');
  });

  it('flags amounts in AI-proposed text', async () => {
    const { ai } = fakeClient(() => toolReply({ ...valid, district: 'son fiyat 1.250.000 TL' }));
    const r = await extractListing(ai, 't');
    expect(r.warnings).toEqual(['text_flagged:district']);
  });

  it('never returns a price key', async () => {
    const { ai } = fakeClient(() => toolReply({ ...valid, price: 1_250_000 }));
    const r = await extractListing(ai, 't');
    expect(JSON.stringify(r)).not.toMatch(/price|1250000/i);
    expect('price' in r).toBe(false);
    expect('price' in r.specs).toBe(false);
  });

  it('returns empty result with ai_failed when the client throws', async () => {
    const { ai } = fakeClient(() => { throw new Error('boom'); });
    const r = await extractListing(ai, 't');
    expect(r.title).toBe('');
    expect(r.warnings).toContain('ai_failed');
    expect(r.specs.paintedParts).toEqual([]);
  });
});
