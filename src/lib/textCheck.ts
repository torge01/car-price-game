// Rule-based leak checker for owner-reviewed text. Pure: also runs in the browser.
//
// Rules (kept deliberately simple):
// - phone:      a run of digits separated only by spaces, dots, dashes or parentheses that forms
//               10 digits starting with 5, or 11 starting with 05, optionally with a 90 / +90 / 0090
//               prefix. Digit groups must not be cut in the middle.
// - keyword:    words STARTING with a stem (fiyat, pazarlık, takas, whatsapp, telefon, numara, mesaj,
//               iletişim/iletisim) so suffixed forms match ("fiyatı"); "tel" and explicit call forms
//               of "ara" (not the bare stem: "araç", "araba") match whole words only. Case-insensitive
//               with Turkish casing. Word starts use \p{L} lookarounds because JS \b ignores
//               ı ş ğ ü ö ç İ. The whole word is flagged.
// - amount:     a number that looks like money: followed by TL/₺/lira/bin/milyon/m/k (incl. shorthand
//               "1M5" = 1.5 million, "850K"; thousands may be grouped by dots or spaces: "1 250 000"), or >= 10,000 with no unit. Numbers followed by a non-money
//               unit (km, cc, hp, bg, model, ...) are never amounts.
// - near_price: only when a price is given. Any parsed number value (unit multipliers applied, so
//               "1M5", "1,5 milyon", "1.500 bin" count) within +/-15 % of the price. Ignored:
//               non-money units (km/cc/hp/bg/model/...), unitless year-like 19xx/20xx, and
//               digits inside a phone number.
// start/end index into the original string (lowercasing below is length-preserving).

export type TextFlag = {
  start: number;
  end: number;
  reason: 'phone' | 'amount' | 'near_price' | 'keyword';
  match: string;
};

const STEMS = ['fiyat', 'pazarlık', 'takas', 'whatsapp', 'telefon', 'numara', 'mesaj', 'iletişim', 'iletisim'];
const WHOLE_WORDS = [
  'tel', 'ara', 'arayın', 'arayınız', 'arayabilirsiniz', 'arayabilirsin', 'aramayın', 'aramayınız',
  'arayan', 'arama', 'aranız', 'arasın', 'arasınız', 'ararsınız', 'ararsanız', 'arayınca', 'arayıp',
];
const NEAR_TOLERANCE = 0.15;
const AMOUNT_MIN_UNITLESS = 10_000;

// Per-UTF-16-unit Turkish lowercase so offsets stay aligned with the original text.
function lowerKeepLength(s: string): string {
  let out = '';
  for (const ch of s) {
    const l = ch.toLocaleLowerCase('tr');
    out += l.length === ch.length ? l : ch;
  }
  return out;
}

const PHONE_CANDIDATE_RE = /(?<!\d)\+?\(?\d(?:[\s.()-]{0,2}\d)*/gu;
const PHONE_DIGITS_RE = /^(?:00)?(?:90)?0?5\d{9}$/;

function findPhones(text: string): [number, number][] {
  const out: [number, number][] = [];
  for (const m of text.matchAll(PHONE_CANDIDATE_RE)) {
    const base = m.index!;
    const pos: number[] = [];
    for (let i = 0; i < m[0].length; i++) if (/\d/.test(m[0][i])) pos.push(base + i);
    const groupStart = (i: number) => i === 0 || pos[i] - pos[i - 1] > 1;
    const groupEnd = (i: number) => i === pos.length - 1 || pos[i + 1] - pos[i] > 1;
    for (let i = 0; i < pos.length; ) {
      let found = 0;
      if (groupStart(i)) {
        for (const len of [14, 13, 12, 11, 10]) {
          const j = i + len - 1;
          if (j >= pos.length || !groupEnd(j)) continue;
          const digits = pos.slice(i, j + 1).map((p) => text[p]).join('');
          if (PHONE_DIGITS_RE.test(digits)) { found = len; break; }
        }
      }
      if (found) {
        let start = pos[i];
        if (i === 0 && m[0][0] === '+') start = base; // keep a leading "+"
        out.push([start, pos[i + found - 1] + 1]);
        i += found;
      } else i++;
    }
  }
  return out;
}

const KEYWORD_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:(?:${STEMS.join('|')})\\p{L}*|(?:${[...WHOLE_WORDS].sort((a, b) => b.length - a.length).join('|')})(?![\\p{L}\\p{N}]))`,
  'gu',
);

const MONEY_UNITS = new Set(['tl', '₺', 'lira', 'bin', 'milyon', 'm', 'k']);
const NUMBER_RE =
  /(?<![\d.,\p{L}])(\d{1,3}(?:[.\u00a0 ]\d{3})+(?!\d)(?:,\d+)?|\d+(?:[.,]\d+)?)(?:\s*(tl|₺|lira|bin|milyon|m2|m²|km|m|k|cc|hp|bg|model|kg|lt|l|mm|cm|ps|kw|nm|adet|gün|ay|yıl)(?!\p{L})(\d{1,3}(?!\d))?)?/gu;

function parseNumber(raw: string): number {
  if (/^\d{1,3}([.\u00a0 ]\d{3})+(,\d+)?$/u.test(raw)) return Number(raw.replace(/[.\u00a0 ]/g, '').replace(',', '.'));
  return Number(raw.replace(',', '.'));
}

export function flagText(text: string, price: number | null): TextFlag[] {
  const flags: TextFlag[] = [];
  const lower = lowerKeepLength(text);
  const push = (start: number, end: number, reason: TextFlag['reason']) =>
    flags.push({ start, end, reason, match: text.slice(start, end) });

  const phoneRanges = findPhones(text);
  for (const [s, e] of phoneRanges) push(s, e, 'phone');
  const inPhone = (i: number) => phoneRanges.some(([s, e]) => i >= s && i < e);

  for (const m of lower.matchAll(KEYWORD_RE)) push(m.index!, m.index! + m[0].length, 'keyword');

  for (const m of lower.matchAll(NUMBER_RE)) {
    const start = m.index!;
    if (inPhone(start)) continue;
    const unit = m[2] ?? null;
    if (unit !== null && !MONEY_UNITS.has(unit)) continue; // km, cc, hp, ... never money
    let value = parseNumber(m[1]);
    if (!Number.isFinite(value)) continue;
    const end = start + m[0].length;
    if (unit === 'bin' || unit === 'k') value *= 1_000;
    else if (unit === 'milyon' || unit === 'm') {
      value *= 1_000_000;
      if (m[3]) value += Number(`0.${m[3]}`) * 1_000_000; // "1M5" = 1.5 million
    }
    const isMoneyUnit = unit !== null;
    const yearLike = !isMoneyUnit && /^(19|20)\d{2}$/.test(m[1]);
    if (yearLike) continue;
    if (isMoneyUnit || value >= AMOUNT_MIN_UNITLESS) push(start, end, 'amount');
    if (price !== null && price > 0 && Math.abs(value - price) / price <= NEAR_TOLERANCE) {
      push(start, end, 'near_price');
    }
  }

  return flags.sort((a, b) => a.start - b.start || a.end - b.end);
}
