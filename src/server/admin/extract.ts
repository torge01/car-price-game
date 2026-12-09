import 'server-only';
import type Anthropic from '@anthropic-ai/sdk';
import * as cheerio from 'cheerio';
import { isCalendarDate } from '@/lib/day';
import { flagText } from '@/lib/textCheck';
import type { CarSpecs } from '@/lib/types';
import { EMPTY_SPECS } from '@/lib/specs';

export const EXTRACT_MODEL = 'claude-haiku-5-5';

export type ExtractResult = {
  title: string;
  city: string | null;
  district: string | null;
  listedOn: string | null;
  specs: CarSpecs;
  description: string;
  warnings: string[];
};

const BLOCKS = 'div,p,li,ul,ol,dl,dt,dd,tr,td,th,h1,h2,h3,h4,h5,h6,section,article,table,br,a,span,strong,b';

/** Listing HTML -> plain text. Uses #classifiedDetail when present (drops "similar listings"). */
export function htmlToText(html: string): string {
  const $ = cheerio.load(html);
  $('script, style, noscript').remove();
  const root = $('#classifiedDetail').first();
  const scope = root.length ? root : $('body');
  scope.find(BLOCKS).each((_, el) => {
    $(el).prepend(' ').append(' ');
  });
  return scope
    .text()
    .replace(/[İIi]lan\s*No\s*:?\s*\d+/giu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SYSTEM_PROMPT = `Sen Türkçe ikinci el araç ilanlarını işleyen bir veri çıkarma yardımcısısın. Kullanıcı bir ilan sayfasının düz metnini verir. Her zaman save_listing aracını çağır.
- Teknik özellikleri ilandaki özellik satırlarından çıkar; ilanda yoksa null (listeler için boş liste) bırak. Tahmin etme.
- Başlığı (satıcının reklam başlığını) kullanma; make/series/model alanlarını ilandaki Marka, Seri ve Model satırlarından ayrı ayrı al.
- heavyDamage: ilandaki "Ağır Hasar Kayıtlı" satırı Evet ise true, Hayır ise false; satır yoksa null.
- description alanı için açıklamayı yeniden yaz: yalnızca aracla ilgili gerçekleri (bakım, lastik, aksesuar, durum, donanım) tut.
- Şunları kesinlikle kaldır: telefon numaraları, fiyatlar ve fiyat ipuçları ("son fiyat", "pazarlık payı ...", "takas", rakam içeren bütçe ifadeleri), kişi isimleri, galeri/mağaza/bayi adları, URL'ler, ilan numaraları, iletişim yönlendirmeleri ("arayın", "WhatsApp'tan yazın").
- Sayısal alanlar (year, km, damageRecordTL) birim içermeyen sayı olmalıdır. listedOn YYYY-MM-DD biçiminde olmalıdır.
- Fiyat alanı yoktur; ilandaki fiyatı hiçbir yerde yazma.`;

const str = (d: string) => ({ type: ['string', 'null'], description: d });
const num = (d: string) => ({ type: ['number', 'null'], description: d });
const strList = (d: string) => ({ type: 'array', items: { type: 'string' }, description: d });

const SAVE_LISTING_TOOL: Anthropic.Messages.Tool = {
  name: 'save_listing',
  description: 'Save the extracted listing fields.',
  input_schema: {
    type: 'object',
    properties: {
      make: str('Marka, e.g. Renault'),
      series: str('Seri, e.g. Megane veya 911'),
      model: str('Model, ilandaki Model satırı, e.g. 1.5 dCi Icon veya Turbo'),
      condition: str('Araç Durumu, e.g. İkinci El veya Sıfır'),
      engineSize: str('Motor Hacmi, e.g. 1461 cc'),
      warranty: str('Servis Garantisi, ilandaki gibi, e.g. Hayır'),
      heavyDamage: { type: ['boolean', 'null'], description: 'Ağır Hasar Kayıtlı: Evet = true, Hayır = false' },
      plateOrigin: str('Plaka / Uyruk, e.g. Türkiye (TR) Plakalı'),
      city: str('İl'),
      district: str('İlçe'),
      listedOn: str('İlan tarihi, YYYY-MM-DD'),
      year: num('Model yılı'),
      km: num('Kilometre, sadece sayı'),
      fuel: str('Yakıt'),
      gearbox: str('Vites'),
      color: str('Renk'),
      bodyType: str('Kasa tipi'),
      enginePower: str('Motor gücü, e.g. 110 hp'),
      drivetrain: str('Çekiş'),
      paintedParts: strList('Boyalı parçalar'),
      changedParts: strList('Değişen parçalar'),
      damageRecordTL: num('Hasar kaydı tutarı (TL), sadece sayı'),
      sellerType: str('Kimden (sahibinden/galeriden...)'),
      description: { type: 'string', description: 'Temizlenmiş, yalnızca araç gerçeklerini içeren açıklama' },
    },
    required: ['description'],
  },
};

function toStr(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t : null;
}

function toNum(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const cleaned = v.replace(/[^\d.,]/g, '');
  if (!/\d/.test(cleaned)) return null;
  const n = /^\d{1,3}(\.\d{3})+$/.test(cleaned) ? Number(cleaned.replace(/\./g, '')) : Number(cleaned.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function toStrList(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  return v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean);
}

/** Evet/Var -> true, Hayır/Yok -> false (any case, trimmed); anything else -> null. */
function toYesNo(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v;
  if (typeof v !== 'string') return null;
  const t = v.trim().toLocaleLowerCase('tr');
  if (t === 'evet' || t === 'var') return true;
  if (t === 'hayır' || t === 'yok') return false;
  return null;
}

function emptyResult(warnings: string[]): ExtractResult {
  return {
    title: '', city: null, district: null, listedOn: null, description: '', warnings,
    specs: { ...EMPTY_SPECS, paintedParts: [], changedParts: [] },
  };
}

function fromToolInput(input: unknown): ExtractResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return emptyResult(['invalid_tool_input']);
  }
  const o = input as Record<string, unknown>;
  const r = emptyResult([]);
  const warn = (w: string) => r.warnings.push(w);
  const present = (k: string) => o[k] !== undefined && o[k] !== null;

  const text = (k: string, required = false): string | null => {
    if (!present(k)) {
      if (required) warn(`missing:${k}`);
      return null;
    }
    const v = toStr(o[k]);
    if (v === null) warn(`invalid:${k}`);
    return v;
  };
  const number = (k: string): number | null => {
    if (!present(k)) return null;
    const v = toNum(o[k]);
    if (v === null) warn(`invalid:${k}`);
    return v;
  };
  const yesNo = (k: string): boolean | null => {
    if (!present(k)) return null;
    const v = toYesNo(o[k]);
    if (v === null) warn(`invalid:${k}`);
    return v;
  };
  const list = (k: string): string[] => {
    if (!present(k)) return [];
    const v = toStrList(o[k]);
    if (v === null) warn(`invalid:${k}`);
    return v ?? [];
  };

  const s = r.specs;
  s.make = text('make', true);
  s.series = text('series', true);
  s.model = text('model', true);
  r.title = [s.make, s.series, s.model].filter(Boolean).join(' ');
  r.city = text('city');
  r.district = text('district');
  const listedOn = text('listedOn');
  if (listedOn !== null && !isCalendarDate(listedOn)) warn('invalid:listedOn');
  else r.listedOn = listedOn;
  r.description = text('description', true) ?? '';

  const year = number('year');
  if (year !== null && (!Number.isInteger(year) || year < 1950 || year > 2100)) warn('invalid:year');
  else s.year = year;
  s.km = number('km');
  s.damageRecordTL = number('damageRecordTL');
  s.fuel = text('fuel');
  s.gearbox = text('gearbox');
  s.color = text('color');
  s.bodyType = text('bodyType');
  s.enginePower = text('enginePower');
  s.drivetrain = text('drivetrain');
  s.sellerType = text('sellerType');
  s.condition = text('condition');
  s.engineSize = text('engineSize');
  s.warranty = text('warranty');
  s.plateOrigin = text('plateOrigin');
  s.heavyDamage = yesNo('heavyDamage');
  s.paintedParts = list('paintedParts');
  s.changedParts = list('changedParts');
  // AI-proposed text must not carry phones, amounts or contact hints.
  for (const field of ['title', 'city', 'district', 'description'] as const) {
    const value = r[field];
    if (value && flagText(value, null).length > 0) warn(`text_flagged:${field}`);
  }
  return r;
}

/** One forced-tool call; never throws. Output fields are validated one by one. */
export async function extractListing(ai: Anthropic, text: string): Promise<ExtractResult> {
  let response: Anthropic.Messages.Message;
  try {
    response = await ai.messages.create({
      model: EXTRACT_MODEL,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: [SAVE_LISTING_TOOL],
      tool_choice: { type: 'tool', name: 'save_listing' },
      messages: [{ role: 'user', content: text }],
    });
  } catch {
    return emptyResult(['ai_failed']);
  }
  const block = response.content?.find(
    (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use' && b.name === 'save_listing',
  );
  if (!block) return emptyResult(['no_tool_call']);
  return fromToolInput(block.input);
}
